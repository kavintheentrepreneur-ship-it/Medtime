// Firebase Cloud Messaging background Service Worker (Phase 4)
importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js");

const firebaseConfig = {
  apiKey: "AIzaSyBB37Cnj9YI0V0GNgacEqzcgx9eFItMWFQ",
  authDomain: "medtime-da276.firebaseapp.com",
  projectId: "medtime-da276",
  storageBucket: "medtime-da276.firebasestorage.app",
  messagingSenderId: "466816244110",
  appId: "1:466816244110:web:4be719fa1b5c5562152cdf",
};

firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notificationTitle = payload.notification?.title || payload.data?.title || "Medtime Alert";
  const notificationOptions = {
    body: payload.notification?.body || payload.data?.body || "You have an update regarding your clinic appointment.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: payload.data,
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
