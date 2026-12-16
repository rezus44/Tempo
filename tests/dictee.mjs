import assert from "node:assert/strict";
import { parsePhrase } from "../js/phrase.mjs";
const now = new Date(2026, 11, 15, 8, 15);
function check(text, expected) {
  const result = parsePhrase(text, now, 45);
  for (const [key, value] of Object.entries(expected))
    assert.deepEqual(result[key], value, text + " / " + key);
}
check("Relancer le fournisseur demain à 9 heures, échéance vendredi.", {
  title: "Relancer le fournisseur",
  date: "2026-12-16",
  start: "09:00",
  duration: 45,
  dueDate: "2026-12-18",
});
check("Rendez-vous chez le dentiste vendredi à 14h30 pendant une heure à Nantes.", {
  title: "Rendez-vous chez le dentiste",
  date: "2026-12-18",
  start: "14:30",
  duration: 60,
  location: "Nantes",
});
check("Réunion de chantier lundi de 10 heures à midi, typologie professionnel.", {
  title: "Réunion de chantier",
  date: "2026-12-21",
  start: "10:00",
  duration: 120,
  category: "professionnel",
});
check("Déjeuner aujourd’hui de 14h à 16h", { date: "2026-12-15", start: "14:00", duration: 120 });
check("Appeler Luc après-demain à neuf heures et demie", { date: "2026-12-17", start: "09:30" });
check("Sport lundi prochain de 23h à 1h", { date: "2026-12-21", duration: 120 });
check("Train dans deux heures", { title: "Train", date: "2026-12-15", start: "10:15" });
check("Cours demain à 14:30 pendant 45 minutes, agenda Famille, typologie Personnel", {
  title: "Cours",
  calendar: "Famille",
  category: "Personnel",
  duration: 45,
});
check("Visite le 2 janvier à 10 h 15 adresse 5 rue de la Paix, Nantes", {
  date: "2027-01-02",
  location: "5 rue de la Paix, Nantes",
  start: "10:15",
});
check("Garde vendredi de 22h à samedi à 6h", { date: "2026-12-18", start: "22:00", duration: 480 });
check("Essai le 31 février 2027 à 25h", { date: "", start: "" });
check("Essai demain à 8h pendant une demi-heure", { duration: 30 });
check("Essai demain à 8h pendant une heure et demie", { duration: 90 });
check("Penser à appeler Paul demain à 9h", { title: "Penser à appeler Paul", location: "" });
check("Relance pour demain à 9 heures avec une échéance vendredi", {
  title: "Relance",
  dueDate: "2026-12-18",
});
check("Contrôle du vendredi à 22h au samedi à 1h", { title: "Contrôle", duration: 180 });
check("Dîner ce soir à 20h au restaurant", { title: "Dîner", location: "restaurant" });
console.log("OK dictée française");
