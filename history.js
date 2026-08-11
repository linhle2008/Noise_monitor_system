let historyData = [];
let groupedData = [];

// ===========================
// LOAD HISTORY
// ===========================

async function loadHistory() {

    try {

        const response = await fetch("/api/history");
        historyData = await response.json();

        groupHistory();

        updateDashboard();

        renderTable(groupedData);

    } catch (err) {

        console.error(err);

        alert("Cannot load history from database.");

    }

}

// ===========================
// GROUP DATA BY SHIFT
// ===========================

function groupHistory() {

    const map = {};

    historyData.forEach(item => {

        if (!map[item.shift_id]) {

            map[item.shift_id] = {

                shift_id: item.shift_id,

                company_name: item.company_name,

                lex_8h: item.lex_8h,

                created_at: item.created_at,

                tasks: []

            };

        }

        map[item.shift_id].tasks.push({

            task_name: item.task_name,

            laeq: item.laeq,

            exposure_hours: item.exposure_hours,

            contribution_percent: item.contribution_percent

        });

    });

    groupedData = Object.values(map);

}

// ===========================
// DASHBOARD
// ===========================

function updateDashboard() {

    document.getElementById("totalCompanies").innerText = groupedData.length;

    let totalTasks = 0;

    let sumLex = 0;

    groupedData.forEach(item => {

        totalTasks += item.tasks.length;

        sumLex += Number(item.lex_8h);

    });

    document.getElementById("totalTasks").innerText = totalTasks;

    if (groupedData.length > 0) {

        document.getElementById("averageLex").innerText =
            (sumLex / groupedData.length).toFixed(1) + " dBA";

    }
    else {

        document.getElementById("averageLex").innerText = "0 dBA";

    }

}

// ===========================
// RENDER TABLE
// ===========================

function renderTable(data) {

    let tbody = document.querySelector("#historyTable tbody");

    tbody.innerHTML = "";

    data.forEach((item, index) => {

        let date = new Date(item.created_at);

        tbody.innerHTML += `

        <tr>

            <td>${index + 1}</td>

            <td>${item.company_name}</td>

            <td>${date.toLocaleString()}</td>

            <td>${Number(item.lex_8h).toFixed(1)}</td>

            <td>${item.tasks.length}</td>

            <td>

                <button
                    class="view-btn"
                    onclick="showDetail(${item.shift_id})">

                    View Detail

                </button>

            </td>

        </tr>

        `;

    });

}

// ===========================
// SEARCH
// ===========================

function searchCompany() {

    const keyword =
        document.getElementById("searchInput")
            .value
            .toLowerCase();

    const filtered = groupedData.filter(item =>

        item.company_name.toLowerCase().includes(keyword)

    );

    renderTable(filtered);

}

// ===========================
// DETAIL POPUP
// ===========================

function showDetail(id) {

    let company = groupedData.find(item => item.shift_id == id);

    if (!company) return;

    document.getElementById("detailCompany").innerText =
        company.company_name;

    document.getElementById("detailLex").innerText =
        Number(company.lex_8h).toFixed(1) + " dBA";

    document.getElementById("detailDate").innerText =
        new Date(company.created_at).toLocaleString();

    let tbody = document.querySelector("#detailTable tbody");

    tbody.innerHTML = "";

    company.tasks.forEach(task => {

        tbody.innerHTML += `

        <tr>

            <td>${task.task_name}</td>

            <td>${Number(task.laeq).toFixed(1)}</td>

            <td>${task.exposure_hours}</td>

            <td>${Number(task.contribution_percent).toFixed(1)} %</td>

        </tr>

        `;

    });

    document.getElementById("detailModal").style.display = "block";

}

// ===========================
// CLOSE POPUP
// ===========================

function closeModal() {

    document.getElementById("detailModal").style.display = "none";

}

window.onclick = function (event) {

    let modal = document.getElementById("detailModal");

    if (event.target == modal) {

        modal.style.display = "none";

    }

};

// ===========================
// START
// ===========================

loadHistory();