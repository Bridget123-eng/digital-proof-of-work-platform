export const DEFAULT_ACADEMIC_CATEGORIES = Object.freeze([
  { group: "Computing and Technology", name: "B.Tech Computer Science and Engineering (CSE)", isComputing: true },
  { group: "Computing and Technology", name: "B.Tech Information Technology (IT)", isComputing: true },
  { group: "Computing and Technology", name: "B.Tech Artificial Intelligence and Data Science", isComputing: true },
  { group: "Computing and Technology", name: "B.Tech AI and Data Analytics", isComputing: true },
  { group: "Computing and Technology", name: "BCA (Bachelor of Computer Applications)", isComputing: true },
  { group: "Computing and Technology", name: "B.Sc Computer Science", isComputing: true },
  { group: "Computing and Technology", name: "B.Sc Information Technology", isComputing: true },
  { group: "Computing and Technology", name: "B.Sc Data Science", isComputing: true },
  { group: "Computing and Technology", name: "MCA", isComputing: true },
  { group: "Computing and Technology", name: "M.Tech Computer Science", isComputing: true },
  { group: "Computing and Technology", name: "Other Computing and IT-related courses", isComputing: true },
  { group: "Business and Commerce", name: "BBA", isComputing: false },
  { group: "Business and Commerce", name: "B.Com", isComputing: false },
  { group: "Business and Commerce", name: "B.Com Accounting and Finance", isComputing: false },
  { group: "Business and Commerce", name: "MBA", isComputing: false },
  { group: "Business and Commerce", name: "Other Business and Commerce courses", isComputing: false },
  { group: "Other Academic Disciplines", name: "Mechanical Engineering", isComputing: false },
  { group: "Other Academic Disciplines", name: "Civil Engineering", isComputing: false },
  { group: "Other Academic Disciplines", name: "Electrical Engineering", isComputing: false },
  { group: "Other Academic Disciplines", name: "Law", isComputing: false },
  { group: "Other Academic Disciplines", name: "Medicine and Health Sciences", isComputing: false },
  { group: "Other Academic Disciplines", name: "Arts and Humanities", isComputing: false },
  { group: "Other Academic Disciplines", name: "Graphic Design and Multimedia", isComputing: false },
  { group: "Other Academic Disciplines", name: "Other", isComputing: false },
]);

export const normalizeAcademicCategories = (value) => {
  const source = Array.isArray(value) ? value : DEFAULT_ACADEMIC_CATEGORIES;
  const seen = new Set();
  const normalized = source
    .map((category) => ({
      group: String(category?.group || "Other Academic Disciplines").trim().slice(0, 80),
      name: String(category?.name || "").trim().slice(0, 120),
      isComputing: category?.isComputing === true,
    }))
    .filter((category) => {
      const key = category.name.toLowerCase();
      if (!category.name || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 100);
  return normalized.length ? normalized : [...DEFAULT_ACADEMIC_CATEGORIES];
};

export const categoryForName = (name, categories = DEFAULT_ACADEMIC_CATEGORIES) =>
  categories.find((category) => category.name.toLowerCase() === String(name || "").trim().toLowerCase()) || null;
