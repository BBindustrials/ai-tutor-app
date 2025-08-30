// src/components/CSSLoader.tsx
import React, { useEffect } from 'react';

const CSSLoader: React.FC = () => {
  useEffect(() => {
    // Force CSS reload on mobile devices
    const links = document.querySelectorAll('link[rel="stylesheet"]');
    links.forEach(link => {
      const href = link.getAttribute('href');
      if (href && href.includes('static/css')) {
        const newHref = href.split('?')[0] + '?v=' + Date.now();
        link.setAttribute('href', newHref);
      }
    });
  }, []);

  return null;
};

export default CSSLoader;