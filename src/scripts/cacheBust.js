// scripts/cacheBust.js
const fs = require('fs');
const path = require('path');

const buildPath = path.join(__dirname, '../build');

// Function to add content hash to CSS files
function cacheBustCSS() {
  const files = fs.readdirSync(path.join(buildPath, 'static/css'));
  
  files.forEach(file => {
    if (file.endsWith('.css')) {
      const filePath = path.join(buildPath, 'static/css', file);
      const content = fs.readFileSync(filePath, 'utf8');
      
      // Add a version comment at the top
      const versionedContent = `/* Version: ${Date.now()} */\n${content}`;
      fs.writeFileSync(filePath, versionedContent);
    }
  });
  
  console.log('CSS cache busting completed');
}

cacheBustCSS();