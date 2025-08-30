// Example Service Worker file

self.addEventListener('install', event => {
  // Perform install steps
  console.log('Service Worker installing.');
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  console.log('Service Worker activating.');
});

self.addEventListener('fetch', event => {
  // You can customize fetch handling here
  event.respondWith(fetch(event.request));
});
