// Theme management utility
(function() {
  'use strict';

  function loadTheme() {
    const savedTheme = localStorage.getItem('fefo-theme');
    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark-mode');
      document.body.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark-mode');
      document.body.classList.remove('dark');
    }
  }

  function toggleTheme() {
    const isDark = document.documentElement.classList.contains('dark-mode');
    if (isDark) {
      document.documentElement.classList.remove('dark-mode');
      document.body.classList.remove('dark');
      localStorage.setItem('fefo-theme', 'light');
    } else {
      document.documentElement.classList.add('dark-mode');
      document.body.classList.add('dark');
      localStorage.setItem('fefo-theme', 'dark');
    }
  }

  // Initialize theme on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadTheme);
  } else {
    loadTheme();
  }

  // Attach to window for external use
  window.fefoTheme = { loadTheme, toggleTheme };

  // Setup theme toggle button listeners
  document.addEventListener('DOMContentLoaded', () => {
    const themeToggles = document.querySelectorAll('#themeToggle');
    themeToggles.forEach(btn => {
      btn.addEventListener('click', toggleTheme);
    });
  });
})();
