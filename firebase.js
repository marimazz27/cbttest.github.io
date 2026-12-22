import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
export { initializeApp };
export * from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
export * from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Firebase Configuration
export const cfg = {
  apiKey: "AIzaSyD76F4fz0WWAQNE13DQFaV7QPweYn0sjL8",
  authDomain: "onlinecbttes.firebaseapp.com",
  projectId: "onlinecbttes",
  appId: "1:655726878366:web:8296b1dc9c36b33f51a58f"
};
const app = initializeApp(cfg);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// ID login diubah jadi email palsu, peserta tidak perlu tahu
export const emailDari = id => `${id.trim().toLowerCase()}@lonely.web.id`;
