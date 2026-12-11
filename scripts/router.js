/* ===================================================
   KumbhSathi — Client-side Router
   Hash-based routing: #home, #map, #events, etc.
   =================================================== */

const ROUTES = {
  'home':      { page: 'page-home',      nav: 'nav-home',   more: null },
  'schedule':  { page: 'page-schedule',  nav: 'nav-events', more: null },
  'map':       { page: 'page-map',       nav: 'nav-map',    more: null },
  'stay':      { page: 'page-stay',      nav: 'nav-stay',   more: null },
  'transport': { page: 'page-transport', nav: null,         more: 'transport' },
  'lostfound': { page: 'page-lostfound', nav: null,         more: 'lostfound' },
  'emergency': { page: 'page-emergency', nav: null,         more: 'emergency' },
  'news':      { page: 'page-news',      nav: null,         more: 'news' },
  'thanks':    { page: 'page-thanks',    nav: null,         more: null },
  'restaurants': { page: 'page-restaurants', nav: null,       more: null },
  'highlights': { page: 'page-highlights', nav: null,       more: null },
  'akharas':   { page: 'page-akharas',   nav: null,         more: 'akharas' },
  'about':     { page: 'page-about',     nav: null,         more: 'about' },
  'sponsor':   { page: 'page-sponsor',   nav: null,         more: 'sponsor' },
  'crowd':     { page: 'page-crowd',     nav: null,         more: 'crowd' },
  'groups':    { page: 'page-groups',    nav: null,         more: 'groups' },
  'pilgrim':   { page: 'page-pilgrim',   nav: null,         more: 'pilgrim' },
};

let currentRoute = 'home';

function getRoute() {
  const hash = window.location.hash.replace('#', '').toLowerCase().trim();
  return ROUTES[hash] ? hash : 'home';
}

function navigateTo(route, addToHistory) {
  if (addToHistory === undefined) addToHistory = true;
  if (!ROUTES[route]) route = 'home';

  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

  // Show target page
  const targetPage = document.getElementById(ROUTES[route].page);
  if (targetPage) targetPage.classList.add('active');

  // Update bottom nav active states
  document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
  const targetNav = ROUTES[route].nav;
  if (targetNav) {
    const navEl = document.getElementById(targetNav);
    if (navEl) navEl.classList.add('active');
  }

  // Scroll main content to top
  const mainContent = document.getElementById('main-content');
  if (mainContent) mainContent.scrollTop = 0;
  window.scrollTo(0, 0);

  // Close more drawer if open
  closeMoreDrawer();

  // Push to browser history — enables Android back button
  if (addToHistory && route !== currentRoute) {
    var url = route === 'home' ? (window.location.pathname + window.location.search) : '#' + route;
    history.pushState({ route: route }, '', url);
  }

  currentRoute = route;

  // Fire route-specific hooks
  onRouteChange(route);
}

function onRouteChange(route) {
  ksRefreshForRoute(route);
  if (route === 'home') {
    if (typeof loadHomeShahiSnan === 'function') loadHomeShahiSnan();
  }
  if (route === 'map') {
    if (typeof initMap === 'function') initMap();
  }
  if (route === 'news') {
    if (typeof initNews === 'function') initNews();
  }
  if (route === 'groups') {
    if (typeof initGroups === 'function') initGroups();
  }
  if (route === 'crowd') {
    if (typeof initCrowd === 'function') initCrowd();
    else setTimeout(function() { if (typeof initCrowd === 'function') initCrowd(); }, 3000);
  }
  if (route === 'emergency') {
    if (typeof renderFirstAid === 'function') renderFirstAid();
  }
  if (route === 'lostfound') {
    if (typeof renderReports === 'function') renderReports();
  }
  if (route === 'pilgrim') {
    if (typeof initPilgrim === 'function') initPilgrim();
  }
}

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/* --- Android / browser back button via popstate --- */
window.addEventListener('popstate', function(e) {
  var route = (e.state && e.state.route) ? e.state.route : getRoute();
  navigateTo(route, false);
});

/* --- Also handle direct URL hash navigation (bookmarks etc.) --- */
window.addEventListener('hashchange', function() {
  var route = getRoute();
  navigateTo(route, false);
});

/* --- More Drawer --- */
function openMoreDrawer() {
  document.getElementById('more-drawer').classList.add('open');
  document.getElementById('drawer-overlay').classList.add('show');
  document.body.style.overflow = 'hidden';
}

function closeMoreDrawer() {
  document.getElementById('more-drawer').classList.remove('open');
  document.getElementById('drawer-overlay').classList.remove('show');
  document.body.style.overflow = '';
}

/* --- Initialize router --- */
function initRouter() {
  var route = getRoute();
  // Push initial state so back button from first page works correctly
  history.replaceState({ route: route }, '', window.location.href);
  navigateTo(route, false);

  // Bottom nav click handlers
  document.querySelectorAll('.nav-item[data-route]').forEach(function(item) {
    item.addEventListener('click', function() {
      var r = item.dataset.route;
      if (r === 'more') {
        openMoreDrawer();
      } else {
        navigateTo(r);
      }
    });
  });

  // More drawer item click handlers
  document.querySelectorAll('.drawer-item[data-route]').forEach(function(item) {
    item.addEventListener('click', function() {
      navigateTo(item.dataset.route);
    });
  });

  // Overlay click closes drawer
  document.getElementById('drawer-overlay').addEventListener('click', closeMoreDrawer);

  // Quick access card clicks
  document.querySelectorAll('[data-nav]').forEach(function(el) {
    el.addEventListener('click', function() { navigateTo(el.dataset.nav); });
  });
}


function ksRefreshForRoute(route) {
  try {
    if (window.KumbhNative && typeof window.KumbhNative.setRefreshEnabled === 'function') {
      window.KumbhNative.setRefreshEnabled(!(route === 'map' || route === 'groups'));
    }
  } catch (e) {}
}
