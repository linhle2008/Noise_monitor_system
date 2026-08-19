let taskData = [];
let taskList = ["Grinding", "Welding", "Assembly"];
let isStartingNewMeasurement = false; // mới thêm 
// Biến toàn cục dùng để quản lý bộ đếm thời gian ảo (chỉ để nhìn trực quan)
let visualTimer = null; 

// Hàm gọi lên Server để ra lệnh START và gửi thời gian đo
async function sendStartToServer(duration) {
    try {
        // Gửi thời gian đo trước sang feed measurement_time
        await fetch(`/api/time?value=${duration}`);
        
        // Gửi lệnh START sang feed command
        const response = await fetch("/api/start");
        const data = await response.json();
        
        if(data.ok) {
            // Khi vừa bấm nút, tạm thời hiện trạng thái RUNNING
            document.getElementById("measurementStatus").innerText = data.status;
        }
    } catch (error) {
        console.error("Không thể kết nối tới Server để START:", error);
    }
}

function startMeasurement() {
    let measurementTime = parseInt(document.getElementById("measurementDuration").value);
    let remaining = measurementTime;
      isStartingNewMeasurement = true; // mới thêm 
    // Gọi hàm gửi dữ liệu lên Server trung gian của bạn
    sendStartToServer(measurementTime);

    // Đồng hồ ảo trên giao diện bắt đầu chạy lùi độc lập
    document.getElementById("remainingTime").innerText = remaining;

    // Xóa bộ đếm cũ nếu có để tránh chạy đè lên nhau
    if (visualTimer) clearInterval(visualTimer);

    visualTimer = setInterval(() => {
        remaining--;
        // Nếu đồng hồ ảo về 0 trước khi ESP báo xong, giữ nó ở mức 0s chứ không tự kết thúc
        if (remaining < 0) remaining = 0; 
        
        document.getElementById("remainingTime").innerText = remaining;
    }, 1000);
}

// SỬA ĐỔI: Hàm này bây giờ sẽ nhận giá trị laeq thật từ ESP truyền vào
function finishMeasurement(realLaeq) {
    // Dừng hẳn đồng hồ đếm ngược ảo ngay lập tức
    if (visualTimer) {
        clearInterval(visualTimer);
        visualTimer = null;
    }

    let task = document.getElementById("task").value;
    let exposure = parseFloat(document.getElementById("exposureDuration").value);
    
    // Sử dụng số đo thật thu được từ ESP thay vì số ngẫu nhiên Math.random()
    let laeq = Number(realLaeq.toFixed(1)); 

    document.getElementById("laeq").innerText = laeq;
    document.getElementById("measurementStatus").innerText = "READY"; // Đưa trạng thái đo về READY

    taskData.push({ task: task, laeq: laeq, exposure: exposure });

    calculateContribution();
    updateTable();
    calculateLEX8H();

    document.getElementById("remainingTime").innerText = "0";
}

function calculateContribution() {
    let totalDose = 0;
    taskData.forEach(item => {
        item.dose = item.exposure * Math.pow(10, item.laeq / 10);
        totalDose += item.dose;
    });
    taskData.forEach(item => {
        item.contribution = (item.dose / totalDose * 100).toFixed(1);
    });
}

function updateTable() {
    let table = document.getElementById("taskTable");
    table.innerHTML = `
    <tr>
        <th>Task</th>
        <th>LAeq</th>
        <th>Exposure (h)</th>
        <th>Contribution (%)</th>
        <th>Action</th>
    </tr>`;

    taskData.forEach((item, index) => {
        table.innerHTML += `
        <tr>
            <td>${item.task}</td>
            <td>${item.laeq}</td>
            <td>${item.exposure}</td>
            <td>${item.contribution}%</td>
            <td><button onclick="deleteTask(${index})">Delete</button></td>
        </tr>`;
    });
}

function calculateLEX8H() {
    let sum = 0;
    taskData.forEach(item => {
        sum += item.exposure * Math.pow(10, item.laeq / 10);
    });

    if(taskData.length === 0) {
        document.getElementById("lex8h").innerText = "0";
        document.getElementById("result").innerText = "Waiting...";
        return;
    }

    let lex8h = 10 * Math.log10(sum / 8);
    lex8h = lex8h.toFixed(1);
    document.getElementById("lex8h").innerText = lex8h;

    if(lex8h > 85) {
        document.getElementById("result").innerHTML = "⚠ Exceeded QCVN 24";
    } else {
        document.getElementById("result").innerHTML = "✅ Safe";
    }
}

function deleteTask(index) {
    taskData.splice(index, 1);
    if(taskData.length > 0) { calculateContribution(); }
    updateTable();
    calculateLEX8H();
}

function updateTaskDropdown() {
    let select = document.getElementById("task");
    select.innerHTML = "";
    taskList.forEach(task => {
        select.innerHTML += `<option>${task}</option>`;
    });
}

function addTask() {
    let taskName = document.getElementById("newTask").value.trim();
    if(taskName === "") return;
    taskList.push(taskName);
    updateTaskDropdown();
    document.getElementById("newTask").value = "";
}

// LUỒNG 1: Hàm cập nhật trạng thái thiết bị liên tục từ feed "status" (Đèn xanh/đỏ báo mạng)
async function updateDeviceStatus() {
    try {
        const response = await fetch("/api/status");
        const data = await response.json();
        
        if (data.status !== "OFFLINE" && data.status !== "ERROR") {
            document.getElementById("deviceStatus").innerText = `🟢 ONLINE (${data.status})`;
        } else {
            document.getElementById("deviceStatus").innerText = "🔴 OFFLINE";
        }
    } catch(error) {
        document.getElementById("deviceStatus").innerText = "🔴 OFFLINE";
    }
}

// LUỒNG 2: Hàm kiểm tra chu trình đo từ feed "command" (Đọc chữ START / finish của ESP)
async function checkMeasurementStatus() {
    try {
        const response = await fetch("/api/measurement-status"); // Gọi API mới từ server.js
        const data = await response.json();
        
        let currentUIStatus = document.getElementById("measurementStatus");

       const status = data.measurementStatus.trim();

if (status === "RUNNING") {

    currentUIStatus.innerText = "RUNNING";
     isStartingNewMeasurement = false; // mới thêm
}
else if (status === "READY") {

    // Nếu trước đó đang RUNNING thì nghĩa là ESP vừa đo xong
    if (currentUIStatus.innerText === "RUNNING"&& !isStartingNewMeasurement) {

        const laeqResponse = await fetch("/api/get-laeq");
        const laeqData = await laeqResponse.json();

        let realNoiseFromESP = laeqData.laeq;

        if (Number.isFinite(Number(realNoiseFromESP))) {
            finishMeasurement(realNoiseFromESP);
        } 

    } else  if (!isStartingNewMeasurement) {

        currentUIStatus.innerText = "READY";

    }
}
    } catch (error) {
        console.error("Lỗi kiểm tra trạng thái phép đo:", error);
    }
}

// === KHỞI CHẠY HỆ THỐNG ===
updateTaskDropdown();

// Luồng 1: Cứ mỗi 5 giây kiểm tra kết nối mạng của ESP một lần
setInterval(updateDeviceStatus, 5000); 
updateDeviceStatus();

// Luồng 2: Cứ mỗi 2 giây quét kiểm tra xem ESP đã đo xong để cập nhật Measurement Status chưa
setInterval(checkMeasurementStatus, 2000); 
checkMeasurementStatus();

// ==========================================================
// THÊM MỚI: HÀM GỬI TOÀN BỘ MẢNG TASK VÀ KẾT QUẢ SANG SERVER NODE.JS
// ==========================================================
async function saveDataToPostgres() {
    let companyName = document.getElementById("companyName").value.trim();
    let lex8h = document.getElementById("lex8h").innerText;

    // 1. Kiểm tra điều kiện đầu vào trước khi cho phép lưu
    if (companyName === "") {
        alert("⚠ Please enter the company name before saving!");
        return;
    }
    if (taskData.length === 0) {
        alert("⚠ No tasks measured yet! Please complete at least 1 task.");
        return;
    }

    // Khóa nút bấm lại để tránh người dùng click liên tục nhiều lần
    let btn = document.getElementById("btnSaveDb");
    btn.innerText = "⏳ Saving...";
    btn.disabled = true;

    // 2. Đóng gói dữ liệu đúng định dạng JSON mà Server yêu cầu
    let payload = {
        companyName: companyName,
        lex8h: parseFloat(lex8h),
        tasks: taskData // Gửi mảng chứa {task, laeq, exposure, contribution}
    };

    try {
        // 3. Sử dụng lệnh fetch() để gửi dữ liệu bằng phương thức POST
        const response = await fetch("/api/save-measurement", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        });

        const result = await response.json();

        if (result.ok) {
            alert(`✅ Successfully saved data for "${companyName}" to PostgreSQL!`);
            
            // Xóa sạch dữ liệu cũ trên màn hình để chuẩn bị đo cho công ty tiếp theo
            taskData = [];
            updateTable();
            document.getElementById("lex8h").innerText = "0";
            document.getElementById("companyName").value = "";
            document.getElementById("result").innerText = "Waiting...";
        } else {
            alert("❌ Server Error: " + result.error);
        }
    } catch (error) {
        console.error("Lỗi kết nối API:", error);
        alert("❌ Cannot connect to Server. Please make sure node server.js is running!");
    } finally {
        // Mở khóa lại nút bấm ban đầu
        btn.innerText = "💾 Save to Database";
        btn.disabled = false;
    }
}

