/** @type {import('tailwindcss').Config} */
// Only the base reset is used; colours, sizes and type live in
// src/styles/tokens.css, and components are styled by the files beside it.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"]
};
