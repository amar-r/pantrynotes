// Browsers may deny access to the storage object itself.
export function readPreference(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readBookmarks(recipes) {
  try {
    const ids = JSON.parse(readPreference("pn-saved"));
    const known = new Set(recipes.map((recipe) => recipe.id));
    return Array.isArray(ids)
      ? [...new Set(ids.filter((id) => known.has(id)))]
      : [];
  } catch {
    return [];
  }
}
