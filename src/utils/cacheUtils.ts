// src/utils/cacheUtils.ts
export const clearMobileCache = () => {
  // Check if on mobile
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  
  if (isMobile) {
    try {
      // Clear localStorage and sessionStorage
      localStorage.clear();
      sessionStorage.clear();
      
      // Clear service worker cache
      if ('caches' in window) {
        caches.keys().then(names => {
          names.forEach(name => caches.delete(name));
        });
      }
      
      // Force CSS reload
      const links = document.querySelectorAll('link[rel="stylesheet"]');
      links.forEach(link => {
        const href = link.getAttribute('href');
        if (href) {
          link.setAttribute('href', href.split('?')[0] + '?v=' + Date.now());
        }
      });
      
      console.log('Mobile cache cleared');
    } catch (error) {
      console.warn('Could not clear mobile cache:', error);
    }
  }
};

// Call this on app load
export const initializeApp = () => {
  if (typeof window !== 'undefined') {
    clearMobileCache();
  }
};