"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class ServerMetric extends Model {
    static associate(models) {
      // define association here
    }
  }
  ServerMetric.init(
    {
      serverId: DataTypes.STRING,
      cpuUsagePercent: DataTypes.FLOAT,
      ramUsagePercent: DataTypes.FLOAT,
      diskUsagePercent: DataTypes.FLOAT,
      networkTrafficKbps: {
        type: DataTypes.FLOAT,
        defaultValue: 0,
      },
    },
    {
      sequelize,
      modelName: "ServerMetric",
    },
  );
  return ServerMetric;
};
