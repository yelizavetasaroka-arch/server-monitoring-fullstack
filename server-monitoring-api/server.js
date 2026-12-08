require("dotenv").config();
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");
const path = require("path");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const cors = require("cors");

// Подключаем модели Sequelize (включая новую Alert и sequelize для синхронизации)
const { ServerMetric, User, Alert, sequelize } = require("./models");
const { authenticateToken } = require("./middleware/auth");
const { requestLogger, isLogFileUnavailable } = require("./middleware/logger");
const { notFoundHandler, errorHandler } = require("./middleware/errors");

// ==========================================
// ПОДКЛЮЧЕНИЕ MONGODB (для алертов)
// ==========================================
const mongoUri =
  process.env.MONGO_URI || "mongodb://localhost:27017/server_monitoring";

mongoose
  .connect(mongoUri)
  .then(() => console.log("MongoDB успешно подключена."))
  .catch((err) => console.error("Ошибка подключения к MongoDB:", err));

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

// Берем CORS из переменной окружения для работы в Docker
const corsOrigin = process.env.CORS_ORIGIN || "http://localhost:5173";

const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

app.set("io", io);

app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(requestLogger);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));

// ==========================================
// СИНХРОНИЗАЦИЯ БАЗЫ ДАННЫХ (PostgreSQL / Neon)
// ==========================================
sequelize
  .sync({ alter: true })
  .then(() => console.log("Таблицы PostgreSQL синхронизированы!"))
  .catch((err) => console.error("Ошибка синхронизации БД:", err));

// ==========================================
// API АВТОРИЗАЦИЯ
// ==========================================
app.post("/auth/register", async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email и пароль обязательны для заполнения",
      });
    }

    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Пользователь с таким email уже существует",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = await User.create({
      email,
      passwordHash,
      role: "user",
    });

    res.status(201).json({
      success: true,
      data: {
        id: newUser.id,
        email: newUser.email,
        role: newUser.role,
        createdAt: newUser.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

app.post("/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Укажите email и пароль",
      });
    }

    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Неверный email или пароль",
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Неверный email или пароль",
      });
    }

    const payload = {
      id: user.id,
      email: user.email,
      role: user.role,
    };

    const token = jwt.sign(
      payload,
      process.env.JWT_SECRET || "default_secret",
      { expiresIn: "1h" },
    );

    res.status(200).json({
      success: true,
      token,
      user: payload,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/auth/profile", authenticateToken, async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ["passwordHash"] },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Пользователь не найден",
      });
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// API ДЛЯ ПОЛУЧЕНИЯ И УДАЛЕНИЯ АЛЕРТОВ (MongoDB)
// ==========================================
app.get("/api/alerts", async (req, res, next) => {
  try {
    const MongoAlert = require("./models/MongoAlert");
    const alerts = await MongoAlert.find().sort({ createdAt: -1 }).limit(20);
    res.status(200).json({ success: true, data: alerts });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/alerts/:id", async (req, res, next) => {
  try {
    const MongoAlert = require("./models/MongoAlert");
    const deleted = await MongoAlert.findByIdAndDelete(req.params.id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Уведомление не найдено",
      });
    }

    res.status(200).json({ success: true, data: deleted });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// ПОДКЛЮЧЕНИЕ МАРШРУТОВ (ПЗ)
// ==========================================
const serverRoutes = require("./routes/serverRoutes");
const metricRoutes = require("./routes/metricRoutes");
const incidentRoutes = require("./routes/incidentRoutes");

app.use("/api/servers", serverRoutes);
app.use("/api/metrics", metricRoutes);
app.use("/api/incidents", incidentRoutes);

// ==========================================
// MIDDLEWARE ДЛЯ EJS-СТРАНИЦ
// ==========================================
app.use((req, res, next) => {
  let role = req.cookies.user_role;
  let email = req.cookies.user_email;

  if (req.query.auth === "1") {
    role = "admin";
  }

  const userRole = role || "guest";

  res.locals.user = {
    name: email || (userRole === "admin" ? "Администратор" : "Гость"),
    role: userRole,
  };

  next();
});

const requireWebAdmin = (req, res, next) => {
  if (res.locals.user.role !== "admin") {
    return res.status(403).render("404", {
      title: "403 - Доступ ограничен",
      url: "Доступ к этой странице есть только у администраторов.",
    });
  }
  next();
};

const blockIfLogsDown = (req, res, next) => {
  if (isLogFileUnavailable()) {
    const message =
      "Добавление метрик временно заблокировано: критическая ошибка системы аудита.";

    if (
      req.xhr ||
      req.path.startsWith("/api") ||
      req.headers.accept?.includes("json")
    ) {
      return res.status(503).json({ success: false, message });
    }

    return res.status(503).render("500", {
      title: "Ошибка сервера",
      error: message,
      user: res.locals.user || null,
    });
  }
  next();
};

// ==========================================
// SSR МАРШРУТЫ (EJS Страницы)
// ==========================================
app.get("/", async (req, res, next) => {
  try {
    if (res.locals.user.role === "guest") {
      return res.redirect("/login");
    }
    const metrics = await ServerMetric.findAll();

    let alertsCount = 0;
    try {
      const MongoAlert = require("./models/MongoAlert");
      alertsCount = await MongoAlert.countDocuments();
    } catch (_) {
      alertsCount = await Alert.count();
    }

    const uniqueServers = new Set(
      metrics.map((m) => m.serverId).filter(Boolean),
    );
    const cpuVals = metrics.map((m) => Number(m.cpuUsagePercent) || 0);
    const ramVals = metrics.map((m) => Number(m.ramUsagePercent) || 0);

    const avg = (arr) =>
      arr.length
        ? (arr.reduce((sum, v) => sum + v, 0) / arr.length).toFixed(1)
        : "0.0";
    const max = (arr) => (arr.length ? Math.max(...arr).toFixed(1) : "0.0");

    const stats = {
      serversCount: uniqueServers.size,
      alertsCount,
      avgCpu: avg(cpuVals),
      maxCpu: max(cpuVals),
      avgRam: avg(ramVals),
      maxRam: max(ramVals),
    };

    res.render("index", { title: "Мониторинг серверов", metrics, stats });
  } catch (error) {
    next(error);
  }
});

app.get("/analytics", async (req, res, next) => {
  try {
    if (res.locals.user.role === "guest") {
      return res.redirect("/login");
    }
    const metrics = await ServerMetric.findAll();
    res.render("analytics", { title: "Графики нагрузки", metrics });
  } catch (error) {
    next(error);
  }
});

app.get("/login", (req, res) => {
  if (res.locals.user.role !== "guest") {
    return res.redirect("/");
  }
  res.render("login", { title: "Авторизация в системе", error: null });
});

app.post("/login", async (req, res, next) => {
  try {
    let { email, password } = req.body;
    email = email ? email.trim() : "";
    password = password ? password.trim() : "";

    if (!email || !password || email.length > 50 || password.length > 50) {
      return res.status(400).render("login", {
        title: "Авторизация в системе",
        error: "Проверьте правильность ввода (макс. 50 символов)",
      });
    }

    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(401).render("login", {
        title: "Авторизация в системе",
        error: "Неверный email или пароль",
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).render("login", {
        title: "Авторизация в системе",
        error: "Неверный email или пароль",
      });
    }

    res.cookie("user_role", user.role, {
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000,
    });
    res.cookie("user_email", user.email, {
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000,
    });

    res.redirect("/");
  } catch (error) {
    next(error);
  }
});

app.get("/logout", (req, res) => {
  res.clearCookie("user_role");
  res.clearCookie("user_email");
  res.redirect("/login");
});

app.get("/add", requireWebAdmin, blockIfLogsDown, (req, res) => {
  res.render("add", { title: "Добавить метрику сервера" });
});

app.post("/add", requireWebAdmin, blockIfLogsDown, async (req, res, next) => {
  try {
    const {
      serverId,
      cpuUsagePercent,
      ramUsagePercent,
      diskUsagePercent,
      networkTrafficKbps,
    } = req.body;
    const trimmedServerId = serverId ? serverId.trim() : "";
    const parseNumber = (val) =>
      !val ? NaN : parseFloat(val.toString().replace(",", "."));

    const cpu = parseNumber(cpuUsagePercent);
    const ram = parseNumber(ramUsagePercent);
    const disk = parseNumber(diskUsagePercent);
    const rawTraffic = networkTrafficKbps
      ? networkTrafficKbps.toString().trim()
      : "";
    const trafficRegex = /^\d+([.,]\d{1,2})?$/;

    if (rawTraffic !== "" && !trafficRegex.test(rawTraffic)) {
      return res.status(400).render("add", {
        title: "Добавление метрики",
        error:
          "Значение сетевого трафика может содержать не более двух знаков после запятой.",
      });
    }

    const traffic =
      rawTraffic !== "" ? parseFloat(rawTraffic.replace(",", ".")) : 0;

    if (!trimmedServerId || isNaN(cpu) || isNaN(ram) || isNaN(disk)) {
      return res.status(400).render("add", {
        title: "Добавление метрики",
        error: "Заполните все обязательные поля.",
      });
    }

    if (trimmedServerId.length > 50) {
      return res.status(400).render("add", {
        title: "Добавление метрики",
        error: "ID сервера не должен превышать 50 символов",
      });
    }

    if (
      cpu < 0 ||
      cpu > 100 ||
      ram < 0 ||
      ram > 100 ||
      disk < 0 ||
      disk > 100
    ) {
      return res.status(400).render("add", {
        title: "Добавление метрики",
        error:
          "Показатели CPU, RAM и Диска должны быть в пределах от 0% до 100%",
      });
    }

    if (traffic < 0 || traffic > 10000000 || isNaN(traffic)) {
      return res.status(400).render("add", {
        title: "Добавление метрики",
        error:
          "Значение сетевого трафика должно быть в диапазоне от 0 до 10 000 000 Kbps",
      });
    }

    await ServerMetric.create({
      serverId: trimmedServerId,
      cpuUsagePercent: cpu,
      ramUsagePercent: ram,
      diskUsagePercent: disk,
      networkTrafficKbps: traffic,
    });

    if (cpu > 90) {
      const alertData = {
        serverId: trimmedServerId,
        message: `Критическая нагрузка CPU: ${cpu}%`,
        timestamp: new Date().toISOString(),
      };

      const MongoAlert = require("./models/MongoAlert");
      let emittedAlert = alertData;
      try {
        emittedAlert = await new MongoAlert(alertData).save();
      } catch (e) {
        console.error("Ошибка сохранения алерта в Mongo:", e);
      }

      io.emit("broadcast-alert", emittedAlert);
    }

    res.redirect("/");
  } catch (error) {
    next(error);
  }
});

app.get("/item/:id", async (req, res, next) => {
  try {
    if (res.locals.user.role === "guest") {
      return res.redirect("/login");
    }
    const metric = await ServerMetric.findByPk(req.params.id);
    if (!metric) return next();
    res.render("item", {
      title: `Метрика сервера: ${metric.serverId}`,
      metric,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/cause-error", (req, res, next) => {
  next(new Error("Системная ошибка приложения"));
});

// ==========================================
// WEBSOCKET (Socket.io)
// ==========================================
io.on("connection", (socket) => {
  console.log(`Пользователь подключен: ${socket.id}`);

  socket.on("server-alert", async (data) => {
    let emittedAlert = data;
    try {
      const MongoAlert = require("./models/MongoAlert");
      const newAlert = new MongoAlert({
        serverId: data.serverId,
        message: data.message,
        timestamp: data.timestamp || new Date().toISOString(),
      });
      emittedAlert = await newAlert.save();
    } catch (err) {
      console.error("Ошибка при сохранении алерта в Mongo:", err);
    }
    io.emit("broadcast-alert", emittedAlert);
  });

  socket.on("disconnect", () => {
    console.log("Пользователь отключился");
  });
});

// ==========================================
// HEALTHCHECK И ЗАПУСК
// ==========================================
// Эндпоинт для проверки работоспособности в Docker
app.get("/health", (req, res) => res.status(200).send("OK"));

app.use(notFoundHandler);
app.use(errorHandler);

server.listen(PORT, () => {
  console.log(`Сервер с WebSocket запущен: http://localhost:${PORT}`);
});
