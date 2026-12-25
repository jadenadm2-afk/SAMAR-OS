document.addEventListener('DOMContentLoaded', () => {
  const printBtn = document.getElementById('printBtn');
  if (printBtn) printBtn.addEventListener('click', () => window.print());

  const roleSearch = document.getElementById('roleSearch');
  const roleRows = Array.from(document.querySelectorAll('#rolesTable tbody tr'));
  if (roleSearch) {
    roleSearch.addEventListener('input', () => {
      const q = roleSearch.value.trim().toLowerCase();
      roleRows.forEach((row) => {
        row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });
  }

  const moduleSearch = document.getElementById('moduleSearch');
  const moduleCards = Array.from(document.querySelectorAll('#modulesGrid .module-card'));
  if (moduleSearch) {
    moduleSearch.addEventListener('input', () => {
      const q = moduleSearch.value.trim().toLowerCase();
      moduleCards.forEach((card) => {
        card.style.display = card.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });
  }
});
