const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

function loadConfig(configPath = null) {
  const defaultPath = path.join(__dirname, '../../config.yaml');
  const finalPath = configPath || defaultPath;

  if (!fs.existsSync(finalPath)) {
    throw new Error(`Config file not found: ${finalPath}`);
  }

  const fileContents = fs.readFileSync(finalPath, 'utf8');
  let config = yaml.load(fileContents);

  // Replace environment variables
  config = replaceEnvVars(config);

  return config;
}

function replaceEnvVars(obj) {
  if (typeof obj === 'string') {
    // Replace ${VAR_NAME} with process.env.VAR_NAME
    return obj.replace(/\$\{([^}]+)\}/g, (match, varName) => {
      return process.env[varName] || match;
    });
  }

  if (Array.isArray(obj)) {
    return obj.map(item => replaceEnvVars(item));
  }

  if (typeof obj === 'object' && obj !== null) {
    const result = {};
    for (const key in obj) {
      result[key] = replaceEnvVars(obj[key]);
    }
    return result;
  }

  return obj;
}

module.exports = {
  loadConfig,
  replaceEnvVars
};
