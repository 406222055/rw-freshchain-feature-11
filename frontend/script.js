const state = {
  suppliers: [],
  products: [],
  leaders: [],
  orders: [],
  summary: {},
  pickingList: [],
  dateRange: {
    startDate: '',
    endDate: ''
  },
  dailyStats: [],
  categoryStats: []
};

const chartColors = {
  orderCount: '#34699a',
  sales: '#2d6a4f',
  categories: ['#2d6a4f', '#34699a', '#c47b22', '#b94a48', '#6b4c9a', '#4c9a88', '#9a6b4c', '#884c9a']
};

const statusTone = {
  '待分拣': 'amber',
  '已分拣': 'blue',
  '配送中': 'blue',
  '已签收': 'green',
  '已取消': 'red'
};

const money = value => `¥${Number(value || 0).toFixed(2)}`;

function $(selector, root = document) {
  return root.querySelector(selector);
}

function $all(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => el.classList.remove('show'), 2200);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || '请求失败');
  }
  return payload;
}

function formPayload(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function initDateRange() {
  const today = new Date();
  const endDate = today.toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(today.getDate() - 6);
  const startDate = sevenDaysAgo.toISOString().slice(0, 10);

  state.dateRange.startDate = startDate;
  state.dateRange.endDate = endDate;

  const startInput = $('#startDate');
  const endInput = $('#endDate');
  if (startInput) startInput.value = startDate;
  if (endInput) endInput.value = endDate;
  if (endInput) endInput.max = endDate;
  if (startInput) startInput.max = endDate;
}

async function loadDailyStats() {
  const { startDate, endDate } = state.dateRange;
  const params = new URLSearchParams({ startDate, endDate });
  return request(`/api/statistics/daily?${params.toString()}`);
}

async function loadCategoryStats() {
  const { startDate, endDate } = state.dateRange;
  const params = new URLSearchParams({ startDate, endDate });
  return request(`/api/statistics/category?${params.toString()}`);
}

async function loadSummaryByDate() {
  const { startDate, endDate } = state.dateRange;
  const params = new URLSearchParams({ startDate, endDate });
  return request(`/api/summary/by-date?${params.toString()}`);
}

async function loadOrdersByDate() {
  const { startDate, endDate } = state.dateRange;
  const params = new URLSearchParams({ startDate, endDate });
  return request(`/api/orders/by-date?${params.toString()}`);
}

function showChartLoading(chartId) {
  const canvas = $(`#${chartId}`);
  if (!canvas) return;
  const wrap = canvas.closest('.chart-wrap');
  if (!wrap) return;

  let loadingEl = wrap.querySelector('.chart-loading');
  if (!loadingEl) {
    loadingEl = document.createElement('div');
    loadingEl.className = 'chart-loading';
    loadingEl.textContent = '加载中...';
    wrap.appendChild(loadingEl);
  }
  loadingEl.style.display = 'grid';
}

function hideChartLoading(chartId) {
  const canvas = $(`#${chartId}`);
  if (!canvas) return;
  const wrap = canvas.closest('.chart-wrap');
  if (!wrap) return;
  const loadingEl = wrap.querySelector('.chart-loading');
  if (loadingEl) {
    loadingEl.style.display = 'none';
  }
}

async function loadDashboardData() {
  showChartLoading('trendChart');
  showChartLoading('categoryChart');

  try {
    const [dailyData, categoryData, summaryData, ordersData] = await Promise.all([
      loadDailyStats(),
      loadCategoryStats(),
      loadSummaryByDate(),
      loadOrdersByDate()
    ]);
    state.dailyStats = dailyData;
    state.categoryStats = categoryData;
    state.filteredSummary = summaryData;
    state.filteredOrders = ordersData;

    renderMetrics(summaryData);
    renderCharts();
    renderOrders(ordersData);
  } catch (error) {
    toast(error.message || '数据加载失败');
  } finally {
    hideChartLoading('trendChart');
    hideChartLoading('categoryChart');
  }
}

async function loadData() {
  const payload = await request('/api/bootstrap');
  Object.assign(state, payload);
  render();
  await loadDashboardData();
}

function supplierName(id) {
  return state.suppliers.find(item => item.id === Number(id))?.name || '未关联供应商';
}

function productOptions() {
  return state.products
    .filter(product => product.status === 'active' && product.stock > 0)
    .map(product => `<option value="${product.id}">${product.name}｜库存 ${product.stock}</option>`)
    .join('');
}

function renderSelects() {
  const supplierOptions = state.suppliers
    .map(item => `<option value="${item.id}">${item.name}</option>`)
    .join('');
  const leaderOptions = state.leaders
    .map(item => `<option value="${item.id}">${item.name}｜${item.community}</option>`)
    .join('');

  $('[name="supplierId"]', $('#productForm')).innerHTML = supplierOptions;
  $('[name="leaderId"]', $('#orderForm')).innerHTML = leaderOptions;
  $all('.order-product').forEach(select => {
    const currentValue = select.value;
    select.innerHTML = productOptions();
    if (currentValue) {
      select.value = currentValue;
    }
  });
}

function renderMetrics(summary = state.summary) {
  const rows = [
    ['订单数', summary.orderCount || 0],
    ['销售额', money(summary.totalSales)],
    ['待分拣', summary.pendingPickCount || 0],
    ['在售商品', summary.activeProductCount || 0],
    ['库存预警', summary.lowStockCount || 0]
  ];
  $('#metrics').innerHTML = rows
    .map(([label, value]) => `<div class="metric"><span>${label}</span><strong>${value}</strong></div>`)
    .join('');
}

function formatDateLabel(dateStr) {
  const date = new Date(dateStr);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function setupCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  return { ctx, width: rect.width, height: rect.height };
}

function drawTrendChart() {
  const canvas = $('#trendChart');
  if (!canvas) return;
  const { ctx, width, height } = setupCanvas(canvas);

  const data = state.dailyStats;
  if (!data || !data.length) {
    ctx.fillStyle = '#68756d';
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂无数据', width / 2, height / 2);
    return;
  }

  const padding = { top: 30, right: 60, bottom: 50, left: 60 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const orderValues = data.map(d => d.orderCount);
  const salesValues = data.map(d => d.sales);

  const maxOrder = Math.max(...orderValues, 1);
  const maxSales = Math.max(...salesValues, 1);

  const xStep = chartWidth / (data.length - 1 || 1);

  ctx.clearRect(0, 0, width, height);

  ctx.strokeStyle = '#dbe1dc';
  ctx.lineWidth = 1;
  const gridLines = 5;
  for (let i = 0; i <= gridLines; i++) {
    const y = padding.top + (chartHeight / gridLines) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();

    const orderValue = Math.round(maxOrder - (maxOrder / gridLines) * i);
    const salesValue = (maxSales - (maxSales / gridLines) * i).toFixed(0);

    ctx.fillStyle = '#68756d';
    ctx.font = '11px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(orderValue.toString(), padding.left - 10, y + 4);

    ctx.textAlign = 'left';
    ctx.fillText(salesValue.toString(), width - padding.right + 10, y + 4);
  }

  ctx.fillStyle = '#68756d';
  ctx.font = '11px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i < data.length; i++) {
    const x = padding.left + xStep * i;
    ctx.fillText(formatDateLabel(data[i].date), x, height - padding.bottom + 20);
  }

  ctx.fillStyle = '#68756d';
  ctx.font = '11px "Microsoft YaHei", sans-serif';
  ctx.save();
  ctx.translate(18, height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('订单量（单）', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(width - 18, height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('销售额（元）', 0, 0);
  ctx.restore();

  ctx.strokeStyle = chartColors.orderCount;
  ctx.lineWidth = 2;
  ctx.beginPath();
  data.forEach((d, i) => {
    const x = padding.left + xStep * i;
    const y = padding.top + chartHeight - (d.orderCount / maxOrder) * chartHeight;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();

  data.forEach((d, i) => {
    const x = padding.left + xStep * i;
    const y = padding.top + chartHeight - (d.orderCount / maxOrder) * chartHeight;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = chartColors.orderCount;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (d.orderCount > 0) {
      ctx.fillStyle = chartColors.orderCount;
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d.orderCount.toString(), x, y - 10);
    }
  });

  ctx.strokeStyle = chartColors.sales;
  ctx.lineWidth = 2;
  ctx.beginPath();
  data.forEach((d, i) => {
    const x = padding.left + xStep * i;
    const y = padding.top + chartHeight - (d.sales / maxSales) * chartHeight;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();

  data.forEach((d, i) => {
    const x = padding.left + xStep * i;
    const y = padding.top + chartHeight - (d.sales / maxSales) * chartHeight;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = chartColors.sales;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (d.sales > 0) {
      ctx.fillStyle = chartColors.sales;
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d.sales.toFixed(0), x, y - 10);
    }
  });
}

function drawCategoryChart() {
  const canvas = $('#categoryChart');
  if (!canvas) return;
  const { ctx, width, height } = setupCanvas(canvas);

  const data = state.categoryStats;
  if (!data || !data.length) {
    ctx.fillStyle = '#68756d';
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂无数据', width / 2, height / 2);
    return;
  }

  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) / 2 - 20;
  const innerRadius = radius * 0.55;

  ctx.clearRect(0, 0, width, height);

  let startAngle = -Math.PI / 2;
  const total = data.reduce((sum, d) => sum + d.sales, 0);

  data.forEach((item, index) => {
    const sliceAngle = (item.sales / total) * Math.PI * 2;
    const endAngle = startAngle + sliceAngle;
    const color = chartColors.categories[index % chartColors.categories.length];

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.arc(centerX, centerY, radius, startAngle, endAngle);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (item.percentage >= 5) {
      const midAngle = startAngle + sliceAngle / 2;
      const labelRadius = innerRadius + (radius - innerRadius) / 2;
      const labelX = centerX + Math.cos(midAngle) * labelRadius;
      const labelY = centerY + Math.sin(midAngle) * labelRadius;

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${item.percentage}%`, labelX, labelY);
    }

    startAngle = endAngle;
  });

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(centerX, centerY, innerRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1f2a24';
  ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('总销售额', centerX, centerY - 8);

  ctx.fillStyle = '#2d6a4f';
  ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
  ctx.fillText(money(total), centerX, centerY + 18);
}

function renderCategoryLegend() {
  const container = $('#categoryLegend');
  if (!container) return;

  const data = state.categoryStats;
  if (!data || !data.length) {
    container.innerHTML = '<div class="empty">暂无品类数据</div>';
    return;
  }

  container.innerHTML = data
    .map((item, index) => {
      const color = chartColors.categories[index % chartColors.categories.length];
      return `
        <div class="pie-legend-item">
          <div class="left">
            <span class="dot" style="background: ${color};"></span>
            <span class="category">${item.category}</span>
          </div>
          <div class="right">
            <span>${money(item.sales)}</span>
            <span class="percentage">${item.percentage}%</span>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderCharts() {
  drawTrendChart();
  drawCategoryChart();
  renderCategoryLegend();
}

function renderPicking() {
  $('#pickingRows').innerHTML = state.pickingList.length
    ? state.pickingList
        .map(
          item => `
            <tr>
              <td>${item.productName}</td>
              <td>${item.supplierName}</td>
              <td>${item.quantity} ${item.unit}</td>
              <td>${item.orderCount}</td>
            </tr>
          `
        )
        .join('')
    : '<tr><td colspan="4">暂无待分拣商品</td></tr>';
}

function renderStockAlerts() {
  const rows = state.products.filter(product => product.stock <= product.minStock);
  $('#stockAlerts').innerHTML = rows.length
    ? rows
        .map(
          product => `
            <article class="list-item">
              <h3>${product.name}</h3>
              <p>${supplierName(product.supplierId)}｜当前库存 ${product.stock} ${product.unit}｜安全库存 ${product.minStock}</p>
            </article>
          `
        )
        .join('')
    : '<div class="empty">暂无库存预警</div>';
}

function renderProducts() {
  $('#productCards').innerHTML = state.products
    .map(
      product => `
        <article class="card">
          <h3>${product.name}</h3>
          <p>${supplierName(product.supplierId)}｜${product.category}</p>
          <div class="meta">
            <span class="pill green">团购价 ${money(product.salePrice)}</span>
            <span class="pill">采购价 ${money(product.purchasePrice)}</span>
            <span class="pill ${product.stock <= product.minStock ? 'red' : 'blue'}">库存 ${product.stock} ${product.unit}</span>
          </div>
        </article>
      `
    )
    .join('');
}

function renderOrders(orders = state.orders) {
  $('#orderList').innerHTML = orders.length
    ? orders
        .map(
          order => `
            <article class="order-card">
              <div class="order-top">
                <div>
                  <h3>${order.orderNo}</h3>
                  <p>${order.customerName}｜${order.customerPhone}</p>
                  <p>${order.leaderName} · ${order.community}｜${order.pickupTime}</p>
                </div>
                <div class="order-total">${money(order.totalAmount)}</div>
              </div>
              <div class="order-lines">
                ${order.items
                  .map(item => `<span>${item.productName} × ${item.quantity} ${item.unit}，小计 ${money(item.subtotal)}</span>`)
                  .join('')}
              </div>
              <div class="meta">
                <span class="pill ${statusTone[order.status] || ''}">${order.status}</span>
                <span class="pill">${order.address}</span>
              </div>
              <button data-advance="${order.id}" ${order.status === '已签收' ? 'disabled' : ''}>推进状态</button>
            </article>
          `
        )
        .join('')
    : '<div class="empty">暂无订单</div>';
}

function renderPartners() {
  $('#supplierList').innerHTML = state.suppliers
    .map(
      supplier => `
        <article class="list-item">
          <h3>${supplier.name}</h3>
          <p>${supplier.contactName}｜${supplier.phone}｜${supplier.category}｜${supplier.settlementCycle}</p>
        </article>
      `
    )
    .join('');

  $('#leaderList').innerHTML = state.leaders
    .map(
      leader => `
        <article class="list-item">
          <h3>${leader.name} · ${leader.community}</h3>
          <p>${leader.phone}｜${leader.address}</p>
        </article>
      `
    )
    .join('');
}

function addOrderItem() {
  const wrapper = document.createElement('div');
  wrapper.className = 'order-line';
  wrapper.innerHTML = `
    <label>商品<select class="order-product" required>${productOptions()}</select></label>
    <label>数量<input class="order-quantity" type="number" min="1" step="1" value="1" required /></label>
    <button type="button" class="icon-btn" title="删除">×</button>
  `;
  $('.icon-btn', wrapper).addEventListener('click', () => {
    wrapper.remove();
    if (!$all('.order-line').length) {
      addOrderItem();
    }
  });
  $('#orderItems').appendChild(wrapper);
}

function collectOrderItems() {
  return $all('.order-line').map(row => ({
    productId: Number($('.order-product', row).value),
    quantity: Number($('.order-quantity', row).value)
  }));
}

function render() {
  renderSelects();
  renderMetrics();
  renderPicking();
  renderStockAlerts();
  renderProducts();
  renderOrders();
  renderPartners();
}

function bindTabs() {
  $all('.tab').forEach(button => {
    button.addEventListener('click', () => {
      $all('.tab').forEach(item => item.classList.remove('is-active'));
      $all('.view').forEach(item => item.classList.remove('is-active'));
      button.classList.add('is-active');
      $(`#${button.dataset.view}`).classList.add('is-active');
    });
  });
}

function bindForms() {
  $('#supplierForm').addEventListener('submit', async event => {
    event.preventDefault();
    try {
      await request('/api/suppliers', {
        method: 'POST',
        body: JSON.stringify(formPayload(event.currentTarget))
      });
      event.currentTarget.reset();
      await loadData();
      toast('供应商已保存');
    } catch (error) {
      toast(error.message);
    }
  });

  $('#leaderForm').addEventListener('submit', async event => {
    event.preventDefault();
    try {
      await request('/api/leaders', {
        method: 'POST',
        body: JSON.stringify(formPayload(event.currentTarget))
      });
      event.currentTarget.reset();
      await loadData();
      toast('团长已保存');
    } catch (error) {
      toast(error.message);
    }
  });

  $('#productForm').addEventListener('submit', async event => {
    event.preventDefault();
    try {
      await request('/api/products', {
        method: 'POST',
        body: JSON.stringify(formPayload(event.currentTarget))
      });
      event.currentTarget.reset();
      await loadData();
      toast('商品已上架');
    } catch (error) {
      toast(error.message);
    }
  });

  $('#orderForm').addEventListener('submit', async event => {
    event.preventDefault();
    try {
      const payload = {
        ...formPayload(event.currentTarget),
        items: collectOrderItems()
      };
      await request('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      event.currentTarget.reset();
      $('#orderItems').innerHTML = '';
      addOrderItem();
      await loadData();
      toast('订单已提交');
    } catch (error) {
      toast(error.message);
    }
  });

  $('#addItem').addEventListener('click', addOrderItem);

  $('#orderList').addEventListener('click', async event => {
    const id = event.target.dataset.advance;
    if (!id) {
      return;
    }
    try {
      await request(`/api/orders/${id}/advance`, { method: 'PATCH' });
      await loadData();
      toast('订单状态已更新');
    } catch (error) {
      toast(error.message);
    }
  });
}

function bindDateRange() {
  const applyBtn = $('#applyDateRange');
  const resetBtn = $('#resetDateRange');
  const startInput = $('#startDate');
  const endInput = $('#endDate');

  if (applyBtn) {
    applyBtn.addEventListener('click', async () => {
      const startDate = startInput?.value;
      const endDate = endInput?.value;

      if (!startDate || !endDate) {
        toast('请选择完整的日期范围');
        return;
      }
      if (new Date(startDate) > new Date(endDate)) {
        toast('起始日期不能晚于结束日期');
        return;
      }

      state.dateRange.startDate = startDate;
      state.dateRange.endDate = endDate;
      await loadDashboardData();
      toast('数据已更新');
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      initDateRange();
      await loadDashboardData();
      toast('已重置为近7日');
    });
  }

  let resizeTimer;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      renderCharts();
    }, 150);
  });
}

async function init() {
  bindTabs();
  bindForms();
  initDateRange();
  bindDateRange();
  addOrderItem();
  await loadData();
}

init().catch(error => toast(error.message));
