import { writable } from 'svelte/store';

function parseLocation() {
  if (typeof window === 'undefined') {
    return { page: 'inventory', sku: null };
  }

  const url = new URL(window.location.href);
  const queryItem = url.searchParams.get('item');
  if (queryItem) {
    return { page: 'item', sku: queryItem.trim() };
  }

  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path === '/' || path === '') {
    return { page: 'inventory', sku: null };
  }
  if (path === '/scan') {
    return { page: 'scan', sku: null };
  }
  if (path === '/print') {
    return { page: 'print', sku: null };
  }

  const itemMatch = path.match(/^\/item\/(.+)$/i);
  if (itemMatch && itemMatch[1]) {
    return { page: 'item', sku: decodeURIComponent(itemMatch[1]) };
  }

  return { page: 'inventory', sku: null };
}

export const route = writable(parseLocation());

export function navigate(path) {
  if (typeof window === 'undefined') return;
  if (window.location.pathname !== path || window.location.search) {
    window.history.pushState({}, '', path);
  }
  route.set(parseLocation());
  window.scrollTo({ top: 0, behavior: 'instant' });
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    route.set(parseLocation());
  });
}
