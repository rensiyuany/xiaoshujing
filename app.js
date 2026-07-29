
// 数据文件名混淆
const _p1 = "xia";
const _p2 = "oshu";
const _p3 = "ren";
const _p4 = ".";
const _p5 = "dat";
const DATA_FILE = _p1 + _p2 + _p3 + _p4 + _p5;

const PBKDF2_ITERATIONS = 150000;

let appData = null;
let monthsList = [];
let currentUser = "";
let currentMonth = "";
let currentSalaryText = "";
let currentUserDetails = null;

// Base64 → forge ByteStringBuffer
function b64ToForgeBytes(b64) {
    return forge.util.createBuffer(forge.util.decode64(b64));
}

// PBKDF2 + AES-256-GCM 解密（使用 node-forge，无需 HTTPS）
function decryptUserData(encryptedObj, password) {
    try {
        const saltBytes = forge.util.decode64(encryptedObj.salt);
        const ivBytes = forge.util.decode64(encryptedObj.iv);
        const dataBytes = forge.util.decode64(encryptedObj.data);

        // PBKDF2 派生 32 字节密钥
        const key = forge.pkcs5.pbkdf2(password, saltBytes, PBKDF2_ITERATIONS, 32, 'sha256');

        // 分离密文和 GCM tag（最后 16 字节是 tag）
        const tagLen = 16;
        const ciphertext = dataBytes.substring(0, dataBytes.length - tagLen);
        const tag = dataBytes.substring(dataBytes.length - tagLen);

        // AES-GCM 解密
        const decipher = forge.cipher.createDecipher('AES-GCM', key);
        decipher.start({
            iv: ivBytes,
            tag: tag,
            tagLength: 128
        });
        decipher.update(forge.util.createBuffer(ciphertext));
        const pass = decipher.finish();

        if (!pass) return null;  // 密码错误，tag 验证失败

        const jsonStr = decipher.output.toString();
        return JSON.parse(jsonStr);
    } catch(e) {
        console.error("解密异常:", e);
        return null;
    }
}

async function loadData() {
    const resDiv = document.getElementById('res');
    try {
        const resp = await fetch(DATA_FILE);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const text = await resp.text();
        if (!text || text.trim() === "") throw new Error("数据文件为空");
        appData = JSON.parse(text);
        if (appData.version !== "5.0") throw new Error("版本不匹配，请重新生成数据");
        monthsList = appData.months || [];
    } catch(e) {
        if (resDiv) {
            resDiv.innerHTML = `<span class="err">数据加载失败：${e.message}</span>`;
            resDiv.classList.add('show');
        }
    }
}

function loadStoredUser() {
    const stored = localStorage.getItem("lastUser");
    if (stored) document.getElementById('name').value = stored;
}
function storeUser(name) { if (name) localStorage.setItem("lastUser", name); }

function chk() {
    let name = document.getElementById('name').value.trim();
    let pwd = document.getElementById('pwd').value.trim();
    let resDiv = document.getElementById('res');
    let monthBox = document.getElementById('monthBox');
    resDiv.innerHTML = '';
    resDiv.classList.remove('show');
    monthBox.classList.remove('show');

    if (!name || !pwd) {
        resDiv.innerHTML = '<span class="err">请填写姓名和查询代码！</span>';
        resDiv.classList.add('show');
        return;
    }
    if (pwd.length !== 6) {
        resDiv.innerHTML = '<span class="err">查询代码必须为6位！</span>';
        resDiv.classList.add('show');
        return;
    }
    if (!appData || !appData.users || !appData.users[name]) {
        resDiv.innerHTML = '<span class="err">未查询到该用户！</span>';
        resDiv.classList.add('show');
        return;
    }

    resDiv.innerHTML = '<span class="loading">正在验证并解密数据...</span>';
    resDiv.classList.add('show');

    // 使用 setTimeout 让 UI 先渲染 loading 提示
    setTimeout(() => {
        const decrypted = decryptUserData(appData.users[name], pwd);
        if (!decrypted) {
            resDiv.innerHTML = '<span class="err">查询代码错误，解密失败！</span>';
            resDiv.classList.add('show');
            return;
        }
        currentUser = name;
        storeUser(name);
        currentUserDetails = decrypted;
        renderMonthButtons();
        monthBox.classList.add('show');
        resDiv.innerHTML = '';
        resDiv.classList.remove('show');
        let firstBtn = document.querySelector('.month-btn');
        if (firstBtn) switchMonth(firstBtn.innerText);
    }, 50);
}

function renderMonthButtons() {
    const box = document.getElementById('monthBox');
    if (!monthsList.length) return;
    const monthFiles = [], bonusFiles = [], otherFiles = [];
    monthsList.forEach(month => {
        if (month.includes('月')) monthFiles.push(month);
        else if (month.includes('奖')) bonusFiles.push(month);
        else otherFiles.push(month);
    });
    monthFiles.sort((a,b) => {
        let aNum = a.match(/(\d+)月/);
        let bNum = b.match(/(\d+)月/);
        return (bNum?parseInt(bNum[1]):0) - (aNum?parseInt(aNum[1]):0);
    });
    let html = '';
    if (monthFiles.length) {
        html += '<div class="button-group"><div class="group-title">月度工资</div><div class="button-row">';
        monthFiles.forEach(m => html += `<div class="month-btn" onclick="switchMonth('${m}')">${m}</div>`);
        html += '</div></div>';
    }
    if (bonusFiles.length) {
        html += '<div class="button-group"><div class="group-title">奖金考核</div><div class="button-row">';
        bonusFiles.forEach(m => html += `<div class="month-btn bonus" onclick="switchMonth('${m}')">${m}</div>`);
        html += '</div></div>';
    }
    if (otherFiles.length) {
        html += '<div class="button-group"><div class="group-title">其他</div><div class="button-row">';
        otherFiles.forEach(m => html += `<div class="month-btn other" onclick="switchMonth('${m}')">${m}</div>`);
        html += '</div></div>';
    }
    box.innerHTML = html;
}

function switchMonth(month) {
    if (!currentUser || !currentUserDetails) return;
    currentMonth = month;
    document.querySelectorAll('.month-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.innerText === month) btn.classList.add('active');
    });
    let userData = currentUserDetails[month];
    let resDiv = document.getElementById('res');
    if (userData && userData.text) {
        currentSalaryText = userData.text;
        resDiv.innerHTML = `<span class="suc">${userData.text.replace(/\n/g, '<br>')}</span>`;
    } else {
        currentSalaryText = "";
        resDiv.innerHTML = '<span class="err">该月份暂无数据</span>';
    }
    resDiv.classList.add('show');
}

function formatNumber(num) {
    return num === parseInt(num) ? num.toString() : num.toFixed(2);
}

function printSalary() {
    if (!currentSalaryText) { alert("请先查询工资信息！"); return; }
    let win = window.open("", "_blank");
    let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>工资单</title><style>body{font-family:Arial;padding:20px}.salary-slip{max-width:800px;margin:0 auto;border:1px solid #ddd;padding:30px}.header{text-align:center;border-bottom:2px solid #333}.content{white-space:pre-wrap}</style></head><body><div class="salary-slip"><div class="header"><h2>干部职工工资单</h2><p>打印时间：${new Date().toLocaleString()}</p></div><div class="content">${currentSalaryText.replace(/\n/g,'<br>')}</div></div><script>window.onload=()=>{window.print();setTimeout(()=>window.close(),500)};<\/script></body></html>`;
    win.document.write(html);
    win.document.close();
}

function showAllMonthsDetail() {
    if (!currentUser || !currentUserDetails) { alert("请先登录查询！"); return; }
    const months = Object.keys(currentUserDetails);
    if (months.length === 0) { alert("暂无工资数据"); return; }
    const sortedMonths = months.slice().sort((a,b) => {
        let aNum = a.match(/(\d+)/);
        let bNum = b.match(/(\d+)/);
        if (aNum && bNum) return parseInt(aNum[1]) - parseInt(bNum[1]);
        return a.localeCompare(b);
    });
    const refMonth = sortedMonths[0];
    const refDetails = currentUserDetails[refMonth].details;
    const incomeOrder = Object.keys(refDetails.income_items || {});
    const deductionOrder = Object.keys(refDetails.deduction_items || {});
    let allIncomeItems = [...incomeOrder];
    let allDeductionItems = [...deductionOrder];
    for (let m of sortedMonths.slice(1)) {
        const details = currentUserDetails[m].details;
        if (details) {
            for (let item of Object.keys(details.income_items || {})) {
                if (!allIncomeItems.includes(item)) allIncomeItems.push(item);
            }
            for (let item of Object.keys(details.deduction_items || {})) {
                if (!allDeductionItems.includes(item)) allDeductionItems.push(item);
            }
        }
    }
    const finalOrder = [...allIncomeItems, ...allDeductionItems];
    let checkboxesHtml = '<div style="margin:15px 0;padding:10px;background:#f9f9f9;border-radius:8px;"><div style="margin-bottom:8px;"><strong>选择月份：</strong> <button type="button" onclick="toggleAllMonths(true)">全选</button> <button type="button" onclick="toggleAllMonths(false)">全不选</button></div><div style="display:flex;flex-wrap:wrap;gap:8px;">';
    sortedMonths.forEach(m => {
        checkboxesHtml += `<label style="margin-right:12px;"><input type="checkbox" class="month-checkbox" value="${m}" checked> ${m}</label>`;
    });
    checkboxesHtml += '</div></div>';
    let tableHtml = `<div id="allMonthsTableContainer" style="overflow-x:auto;"><table id="detailTable" class="detail-table" border="1"><thead><tr><th>工资项目</th>`;
    for (let m of sortedMonths) tableHtml += `<th class="col-month" data-month="${m}">${m}</th>`;
    tableHtml += `</thead><tbody>`;
    for (let item of finalOrder) {
        tableHtml += `<tr><td class="item-name">${item}</td>`;
        for (let m of sortedMonths) {
            let val = 0;
            const details = currentUserDetails[m].details;
            if (details) val = details.income_items[item] || details.deduction_items[item] || 0;
            tableHtml += `<td class="number col-month" data-month="${m}">${formatNumber(val)}</td>`;
        }
        tableHtml += `</tr>`;
    }
    tableHtml += `<tr style="background:#f0f0f0"><td class="item-name"><strong>应发合计</strong></td>`;
    for (let m of sortedMonths) {
        let total = currentUserDetails[m].details?.total_income || 0;
        tableHtml += `<td class="number col-month" data-month="${m}"><strong>${formatNumber(total)}</strong></td>`;
    }
    tableHtml += `</tr><tr style="background:#f0f0f0"><td class="item-name"><strong>扣除合计</strong></td>`;
    for (let m of sortedMonths) {
        let total = currentUserDetails[m].details?.total_deduction || 0;
        tableHtml += `<td class="number col-month" data-month="${m}"><strong>${formatNumber(total)}</strong></td>`;
    }
    tableHtml += `<tr style="background:#ffe0b3"><td class="item-name"><strong>实发金额</strong></td>`;
    for (let m of sortedMonths) {
        let net = currentUserDetails[m].details?.net_income || 0;
        tableHtml += `<td class="number col-month" data-month="${m}"><strong>${formatNumber(net)}</strong></td>`;
    }
    tableHtml += `</tr></tbody></table></div><div style="text-align:center;margin-top:15px"><button onclick="printAllMonthsTable()">打印当前表格</button></div>`;
    const resDiv = document.getElementById('res');
    resDiv.innerHTML = checkboxesHtml + tableHtml;
    resDiv.classList.add('show');
    document.querySelectorAll('.month-checkbox').forEach(cb => {
        cb.addEventListener('change', () => updateTableColumns());
    });
}

function toggleAllMonths(checked) {
    document.querySelectorAll('.month-checkbox').forEach(cb => cb.checked = checked);
    updateTableColumns();
}

function updateTableColumns() {
    const selectedMonths = new Set();
    document.querySelectorAll('.month-checkbox:checked').forEach(cb => selectedMonths.add(cb.value));
    document.querySelectorAll('.col-month').forEach(col => {
        col.style.display = selectedMonths.has(col.getAttribute('data-month')) ? '' : 'none';
    });
}

function printAllMonthsTable() {
    const container = document.getElementById('allMonthsTableContainer');
    if (!container) { alert("请先生成表格"); return; }
    const win = window.open("", "_blank");
    const cloneTable = container.cloneNode(true);
    const printHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>工资全部详表</title><style>body{font-family:Arial;padding:20px}.detail-table{border-collapse:collapse;width:100%}.detail-table th,.detail-table td{border:1px solid #999;padding:6px;text-align:center}.detail-table .item-name{text-align:left}.number{text-align:right}h3{text-align:center}</style></head><body><h3>${currentUser} 工资全部详表</h3>${cloneTable.outerHTML}<div style="text-align:center;margin-top:20px">打印时间：${new Date().toLocaleString()}</div><script>window.onload=()=>{window.print();setTimeout(()=>window.close(),500)};<\/script></body></html>`;
    win.document.write(printHtml);
    win.document.close();
}

window.onload = () => { loadStoredUser(); loadData(); };
document.getElementById('pwd').addEventListener('keypress', e => { if(e.key === 'Enter') chk(); });
