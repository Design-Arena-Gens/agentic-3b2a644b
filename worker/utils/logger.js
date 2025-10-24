const winston = require('winston');
const path = require('path');
const fs = require('fs');

function createLogger(loggingConfig) {
  // Ensure log directory exists
  const logDir = path.dirname(loggingConfig.log_file);
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  const logger = winston.createLogger({
    level: loggingConfig.level || 'info',
    format: winston.format.combine(
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      winston.format.errors({ stack: true }),
      winston.format.printf(({ timestamp, level, message, stack }) => {
        return stack
          ? `${timestamp} [${level.toUpperCase()}]: ${message}\n${stack}`
          : `${timestamp} [${level.toUpperCase()}]: ${message}`;
      })
    ),
    transports: [
      // Console output
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.colorize(),
          winston.format.printf(({ timestamp, level, message }) => {
            return `${timestamp} ${level}: ${message}`;
          })
        )
      }),
      // File output
      new winston.transports.File({
        filename: loggingConfig.log_file,
        maxsize: 10485760, // 10MB
        maxFiles: 5
      })
    ]
  });

  return logger;
}

module.exports = {
  createLogger
};
