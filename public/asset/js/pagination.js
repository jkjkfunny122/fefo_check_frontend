async function fetchAllPages(url) {
  const data = [];
  let page = 1;
  let totalPages;
  do {
    const response = await fetch(`${url}${url.includes('?') ? '&' : '?'}page=${page}`);
    if (!response.ok) throw new Error(`API request failed: ${url} (${response.status})`);
    const result = await response.json();
    if (!Array.isArray(result.data) || !result.pagination ||
        result.pagination.page !== page || result.pagination.pageSize !== 10 ||
        !Number.isSafeInteger(result.pagination.totalPages) || result.pagination.totalPages < 0 ||
        result.data.length > 10) {
      throw new Error(`Invalid paginated response: ${url}`);
    }
    data.push(...result.data);
    totalPages = result.pagination.totalPages;
    page++;
  } while (page <= totalPages);
  return data;
}

function renderPaginated(bodyId, items, render) {
  const body = document.getElementById(bodyId);
  const table = body.closest('table');
  let controls = document.getElementById(`${bodyId}Pagination`);
  if (!controls) {
    controls = document.createElement('div');
    controls.id = `${bodyId}Pagination`;
    controls.className = 'pagination-controls';
    controls.setAttribute('aria-label', 'เปลี่ยนหน้า');
    controls.innerHTML = '<button type="button">ก่อนหน้า</button><span aria-live="polite"></span><button type="button">ถัดไป</button>';
    table.parentElement.insertAdjacentElement('afterend', controls);
  }
  const [previous, next] = controls.querySelectorAll('button');
  const label = controls.querySelector('span');
  const totalPages = Math.ceil(items.length / 10);
  let page = 1;

  function draw() {
    render(items.slice((page - 1) * 10, page * 10));
    label.textContent = `หน้า ${totalPages ? page : 0} / ${totalPages} (${items.length} รายการ)`;
    previous.disabled = page <= 1;
    next.disabled = page >= totalPages;
    controls.hidden = totalPages <= 1;
  }
  previous.onclick = () => { if (page > 1) { page--; draw(); } };
  next.onclick = () => { if (page < totalPages) { page++; draw(); } };
  draw();
}
