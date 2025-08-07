
// avatars-manifest-gen.js
// Run this script with: node avatars-manifest-gen.js
// It will generate avatars.json in the public/avatars directory listing all .svg files.

const fs = require('fs');
const path = require('path');

const avatarsDir = path.join(__dirname, 'public', 'avatars');
const manifestPath = path.join(avatarsDir, 'avatars.json');

fs.readdir(avatarsDir, (err, files) => {
  if (err) {
    console.error('Error reading avatars directory:', err);
    process.exit(1);
  }
  const svgFiles = files
    .filter(f => f.toLowerCase().endsWith('.svg'))
    .map(f => f.replace(/^.*[\\\/]/, ''));
  fs.writeFile(
    manifestPath,
    JSON.stringify(svgFiles, null, 2),
    err => {
      if (err) {
        console.error('Error writing avatars.json:', err);
        process.exit(1);
      }
      console.log(`Generated ${manifestPath} with SVGs:`, svgFiles);
    }
  );
});
