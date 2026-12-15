const TEMPO_VERSION = document.currentScript.dataset.version;
const KEY = "tempo-items-v1",
  FKEY = "tempo-filters-v1",
  CKEY = "tempo-categories-v2",
  defaultCategories = [
    { id: "pro", name: "Professionnel", color: "#3788E5", googleColorId: "9" },
    { id: "pers", name: "Personnel", color: "#39A875", googleColorId: "10" },
    { id: "fam", name: "Famille", color: "#A376D4", googleColorId: "3" },
    { id: "med", name: "Médical", color: "#D95D5D", googleColorId: "11" },
    { id: "admin", name: "Administratif", color: "#E7A23B", googleColorId: "5" },
    { id: "urgent", name: "Urgent", color: "#D84B87", googleColorId: "4" },
  ];
let categories = defaultCategories.map((c) => ({ ...c }));
const googlePalette = [
  ["1", "#7986cb"],
  ["2", "#33b679"],
  ["3", "#8e24aa"],
  ["4", "#e67c73"],
  ["5", "#f6c026"],
  ["6", "#f5511d"],
  ["7", "#039be5"],
  ["8", "#616161"],
  ["9", "#3f51b5"],
  ["10", "#0b8043"],
  ["11", "#d50000"],
];
function closestGoogle(hex) {
  let rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  let c = rgb(hex);
  return googlePalette.reduce(
    (best, p) => {
      let a = rgb(p[1]);
      let d = a.reduce((v, x, i) => v + (x - c[i]) ** 2, 0);
      return d < best.d ? { id: p[0], d } : best;
    },
    { id: "1", d: Infinity },
  ).id;
}
function getCategory(i) {
  return categories.find((c) => c.id === i.category) || categories[0];
}
function displayColor(i) {
  return i.googleOriginalColor && /^#[0-9a-fA-F]{6}$/.test(i.googleOriginalColor)
    ? i.googleOriginalColor
    : getCategory(i).color;
}
function renderCategories() {
  const selectedCategory = $("category").value;
  $("categoryList").innerHTML = categories
    .map(
      (c, i) =>
        `<div class="category-row"><input aria-label="Couleur ${escapeHTML(c.name)}" type="color" value="${c.color}" onchange="updateCategory('${c.id}','color',this.value)"><input aria-label="Nom de catégorie" type="text" maxlength="40" value="${escapeHTML(c.name)}" onchange="updateCategory('${c.id}','name',this.value)"><button class="ghost danger" title="Supprimer" onclick="deleteCategory('${c.id}')" ${categories.length === 1 ? "disabled" : ""}>×</button></div>`,
    )
    .join("");
  $("category").innerHTML = categories
    .map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`)
    .join("");
  if (categories.some((c) => c.id === selectedCategory)) $("category").value = selectedCategory;
}
function persistCategories() {
  localStorage.setItem(CKEY, JSON.stringify(categories));
  window.tempoCloudSettingsChanged?.();
}
function updateCategory(id, field, value) {
  let c = categories.find((c) => c.id === id);
  if (!c) return;
  if (field === "name" && !value.trim()) return renderCategories();
  c[field] = field === "name" ? value.trim() : value;
  if (field === "color") c.googleColorId = closestGoogle(value);
  persistCategories();
  render();
}
function addCategory() {
  categories.push({
    id: "cat-" + crypto.randomUUID(),
    name: "Nouvelle catégorie",
    color: "#7E8999",
    googleColorId: "8",
  });
  persistCategories();
  render();
}
function deleteCategory(id) {
  if (categories.length < 2) return;
  if (items.some((i) => i.category === id)) {
    alert("Cette catégorie est utilisée par des éléments. Réaffecte-les avant de la supprimer.");
    return;
  }
  categories = categories.filter((c) => c.id !== id);
  persistCategories();
  render();
}
function migrateCategory(i) {
  return (
    i.category ||
    { "google-work": "pro", "google-personal": "pers", apple: "pers", shared: "fam", internal: "pers" }[
      i.destination
    ] ||
    "pers"
  );
}
const colors = {
    internal: "#7c8294",
    "google-personal": "#4688e8",
    "google-work": "#36a477",
    apple: "#e5a047",
    shared: "#a579dc",
  },
  names = {
    internal: "Tâche interne",
    "google-personal": "Google personnel",
    "google-work": "Google professionnel",
    apple: "Apple iCloud",
    shared: "Partagé",
  };
