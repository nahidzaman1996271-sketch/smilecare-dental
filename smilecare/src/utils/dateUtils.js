/**
 * SmileCare Dental - Date & Age Utility Helpers
 */

/**
 * Calculate age accurately from date of birth (ISO YYYY-MM-DD or parseable date string)
 * @param {string|Date} dateOfBirth 
 * @returns {number|null} Age in years, or null if invalid
 */
function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (isNaN(dob.getTime())) return null;
  
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  
  return age >= 0 ? age : null;
}

module.exports = {
  calculateAge
};
