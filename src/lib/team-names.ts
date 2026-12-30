/** "Hawai'i Rainbow Warriors" to "hawaii rainbow warriors", "Arizona St" to "arizona state" */
export function normalize(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replaceAll("&", "")
    .replace(/[^a-z0-9]+/g, " ").trim().split(" ")
    .filter((w) => !["university", "univ", "the"].includes(w))
    .map((w, i) => (w === "st" ? (i ? "state" : "saint") : w)).join(" ");
}
