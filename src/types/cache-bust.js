// scripts/cache-bust.js
const fs = require('fs');
const path = require('path');

const buildDir = path.join(__dirname, '../build');

// Function to append timestamp to CSS files
function cacheBustCSS() {
  const timestamp = Date.now();
  
  // Read all HTML files
  const htmlFiles = fs.readdirSync(buildDir).filter(file => file.endsWith('.html'));
  
  htmlFiles.forEach(htmlFile => {
    const htmlPath = path.join(buildDir, htmlFile);
    let content = fs.readFileSync(htmlPath, 'utf8');
    
    // Append timestamp to CSS references
    content = content.replace(
      /(href="[^"]*\.css)(?=")/g, 
      `$1?v=${timestamp}`
    );
    
    fs.writeFileSync(htmlPath, content, 'utf8');
  });
  
  console.log('Cache busting completed with timestamp:', timestamp);
}

cacheBustCSS();