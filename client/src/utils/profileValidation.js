const isAcademicYear = (value) => typeof value === "string" && /^\d{4}\/\d{4}$/.test(value) && Number(value.slice(5)) === Number(value.slice(0, 4)) + 1;
const isPhoneNumber = (value) => typeof value === "string" && (!value || (/^\+?[0-9()\-\s]{7,20}$/.test(value) && (value.match(/\d/g) || []).length >= 7));
module.exports = { isAcademicYear, isPhoneNumber };
