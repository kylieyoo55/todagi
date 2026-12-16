const { getDefaultConfig } = require("expo/metro-config");

// Only bundle this app's folder. The parent folder holds unrelated files
// (another project's components and source photos) that must not be watched.
module.exports = getDefaultConfig(__dirname);
