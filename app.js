// Instantiate our custom data structures globally
const slotManager = new ParkingSlotArray();
const vehicleMap = new ParkingHashMap(16);
const activityQueue = new ParkingQueue(20);

// App State Counters
let dailyRevenue = 0.0;
let totalVehiclesParked = 0;
let nextTokenNum = 10004; // Starts from 10004 since we pre-populate 10001, 10002, 10003
const parkingHistory = [];
const revenueByVehicleType = { Car: 0, Bike: 0, SUV: 0, Bus: 0 };

// Vehicle details utility
const V_RATES = { Bike: 10, Car: 20, SUV: 30, Bus: 50 };

// Nav active state tracking
let activeSection = 'home';

// Selected slot for entry
let currentSelectedSlotId = null;

// Temporary holder for checkout transaction
let activeCheckoutVehicle = null;

// Initialize Application
window.addEventListener('DOMContentLoaded', () => {
    prepopulateMockData();
    autoSuggestSlot();
    updateUI();
    
    // Periodically update active parked vehicles durations & fees
    setInterval(updateRunningTimeData, 1000);
});

// Pre-populate mock parking data for instant display
function prepopulateMockData() {
    const now = new Date();
    
    // Vehicle 1: Bike, parked 5 hours ago
    const t1 = new Date(now.getTime() - 5 * 60 * 60 * 1000);
    const v1 = {
        token: 'PKT-10001',
        vehicleNumber: 'MH-12-PQ-9012',
        type: 'Bike',
        slot: 'B-01',
        entryTime: t1
    };
    slotManager.allocate('B-01', v1);
    vehicleMap.put('PKT-10001', v1);
    vehicleMap.put('MH-12-PQ-9012', v1);
    activityQueue.enqueue({ type: 'Entry', token: 'PKT-10001', vehicle: 'MH-12-PQ-9012', slot: 'B-01', time: t1 });
    totalVehiclesParked++;

    // Vehicle 2: Car, parked 2 hours and 15 mins ago
    const t2 = new Date(now.getTime() - (2 * 60 + 15) * 60 * 1000);
    const v2 = {
        token: 'PKT-10002',
        vehicleNumber: 'KA-03-CD-5678',
        type: 'Car',
        slot: 'A-03',
        entryTime: t2
    };
    slotManager.allocate('A-03', v2);
    vehicleMap.put('PKT-10002', v2);
    vehicleMap.put('KA-03-CD-5678', v2);
    activityQueue.enqueue({ type: 'Entry', token: 'PKT-10002', vehicle: 'KA-03-CD-5678', slot: 'A-03', time: t2 });
    totalVehiclesParked++;

    // Vehicle 3: SUV, parked 40 minutes ago
    const t3 = new Date(now.getTime() - 40 * 60 * 1000);
    const v3 = {
        token: 'PKT-10003',
        vehicleNumber: 'DL-3C-XY-4321',
        type: 'SUV',
        slot: 'C-05',
        entryTime: t3
    };
    slotManager.allocate('C-05', v3);
    vehicleMap.put('PKT-10003', v3);
    vehicleMap.put('DL-3C-XY-4321', v3);
    activityQueue.enqueue({ type: 'Entry', token: 'PKT-10003', vehicle: 'DL-3C-XY-4321', slot: 'C-05', time: t3 });
    totalVehiclesParked++;
}

// Global Navigation
function navigateTo(sectionId) {
    // Hide all sections
    document.querySelectorAll('.page-section').forEach(section => {
        section.classList.remove('active');
    });
    
    // De-activate nav links
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Show target section
    const targetSection = document.getElementById(`${sectionId}-section`);
    if (targetSection) {
        targetSection.classList.add('active');
    }
    
    // Set active nav link
    const navItem = document.getElementById(`nav-${sectionId}`);
    if (navItem) {
        navItem.classList.add('active');
    } else if (['dashboard', 'billing', 'search', 'reports'].includes(sectionId)) {
        // Active operations parent if sub-link is clicked
        document.getElementById('nav-operations').classList.add('active');
    }
    
    activeSection = sectionId;
    updateUI();
}

// Render dynamic elements depending on current view
function updateUI() {
    // Update Stats counters on Home and Dashboard
    const stats = slotManager.getStats();
    
    // Home Stats
    document.getElementById('home-total-slots').innerText = stats.total;
    document.getElementById('home-occupied-slots').innerText = stats.occupied;
    document.getElementById('home-available-slots').innerText = stats.available;
    document.getElementById('home-today-revenue').innerText = `$${dailyRevenue.toFixed(2)}`;
    
    // Dashboard Stats
    document.getElementById('dash-total-slots').innerText = stats.total;
    document.getElementById('dash-occupied-slots').innerText = stats.occupied;
    document.getElementById('dash-available-slots').innerText = stats.available;
    document.getElementById('dash-today-revenue').innerText = `$${dailyRevenue.toFixed(2)}`;

    // Render Slots according to active panel
    if (activeSection === 'dashboard') {
        renderLiveSlotGrid();
        renderActiveVehiclesTable();
    } else if (activeSection === 'reports') {
        renderReportsDashboard();
    }
}

// Auto suggest slot based on selected vehicle type in form
function autoSuggestSlot() {
    const vehicleType = document.getElementById('vehicle-type').value;
    const selectElem = document.getElementById('select-slot');
    selectElem.innerHTML = '';
    
    // Recommended next available slot
    const recommended = slotManager.findNextAvailable(vehicleType);
    
    // Fetch all slots to list backups
    const allSlots = slotManager.toArray();
    const availableSlots = allSlots.filter(s => s.status === 'available');
    
    if (recommended) {
        // Add recommended slot as primary
        const opt = document.createElement('option');
        opt.value = recommended.id;
        opt.innerText = `${recommended.id} (Recommended - Zone ${recommended.zone})`;
        opt.selected = true;
        selectElem.appendChild(opt);
        currentSelectedSlotId = recommended.id;
        
        // Add other available slots of same type
        availableSlots.forEach(s => {
            if (s.id !== recommended.id && s.type === vehicleType) {
                const backupOpt = document.createElement('option');
                backupOpt.value = s.id;
                backupOpt.innerText = `${s.id} (Backup)`;
                selectElem.appendChild(backupOpt);
            }
        });
    } else {
        const opt = document.createElement('option');
        opt.innerText = 'No Available Slots for this type';
        opt.disabled = true;
        selectElem.appendChild(opt);
        currentSelectedSlotId = null;
    }
}

// Generate slot map grouped by Zones
function renderLiveSlotGrid() {
    const container = document.getElementById('live-slot-grid-container');
    container.innerHTML = '';
    
    const slots = slotManager.toArray();
    const zones = {
        'A': { name: 'Zone A - Cars', type: 'Car', list: [] },
        'B': { name: 'Zone B - Motorcycles', type: 'Bike', list: [] },
        'C': { name: 'Zone C - SUVs', type: 'SUV', list: [] },
        'D': { name: 'Zone D - Buses/Heavy', type: 'Bus', list: [] }
    };
    
    // Group slots
    slots.forEach(slot => {
        if (zones[slot.zone]) {
            zones[slot.zone].list.push(slot);
        }
    });
    
    // Render each Zone
    for (const zKey in zones) {
        const zone = zones[zKey];
        const section = document.createElement('div');
        section.className = 'zone-section';
        
        const header = document.createElement('div');
        header.className = 'zone-header';
        
        const title = document.createElement('span');
        title.className = 'zone-title';
        title.innerText = zone.name;
        
        const badge = document.createElement('span');
        badge.className = 'zone-badge';
        const occCount = zone.list.filter(s => s.status === 'occupied').length;
        badge.innerText = `${occCount} / ${zone.list.length} Occupied`;
        
        header.appendChild(title);
        header.appendChild(badge);
        section.appendChild(header);
        
        const grid = document.createElement('div');
        grid.className = 'slot-grid';
        
        zone.list.forEach(slot => {
            const box = document.createElement('div');
            // Check if selected for entry or normal status
            box.className = `slot-box ${slot.status}`;
            if (currentSelectedSlotId === slot.id) {
                box.className = 'slot-box selected';
            }
            
            box.innerHTML = `${slot.id}<span>${slot.status === 'occupied' ? 'Parked' : 'Free'}</span>`;
            
            // Interaction: select slot if available
            box.onclick = () => {
                if (slot.status === 'available') {
                    // Update form selection
                    currentSelectedSlotId = slot.id;
                    const selectElem = document.getElementById('select-slot');
                    
                    // Match select box or inject it
                    let exists = false;
                    for (let i = 0; i < selectElem.options.length; i++) {
                        if (selectElem.options[i].value === slot.id) {
                            selectElem.selectedIndex = i;
                            exists = true;
                            break;
                        }
                    }
                    
                    if (!exists) {
                        const newOpt = document.createElement('option');
                        newOpt.value = slot.id;
                        newOpt.innerText = `${slot.id} (Manual Selection)`;
                        newOpt.selected = true;
                        selectElem.insertBefore(newOpt, selectElem.firstChild);
                        selectElem.selectedIndex = 0;
                    }
                    
                    // Trigger select change logic if needed
                    document.getElementById('vehicle-type').value = slot.type;
                    
                    renderLiveSlotGrid();
                } else {
                    // Show quick checkout modal or autofill search lookup
                    const vehicleNum = slot.vehicle ? slot.vehicle.vehicleNumber : '';
                    if (vehicleNum) {
                        navigateTo('billing');
                        document.getElementById('checkout-search-key').value = vehicleNum;
                        lookupVehicleForCheckout();
                    }
                }
            };
            
            grid.appendChild(box);
        });
        
        section.appendChild(grid);
        container.appendChild(section);
    }
}

// Render active parked vehicles
function renderActiveVehiclesTable() {
    const tbody = document.getElementById('active-vehicles-tbody');
    tbody.innerHTML = '';
    
    const slots = slotManager.toArray();
    const occupied = slots.filter(s => s.status === 'occupied');
    
    if (occupied.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted);">No vehicles currently parked.</td></tr>`;
        return;
    }
    
    occupied.forEach(slot => {
        const vehicle = slot.vehicle;
        const now = new Date();
        const durationData = calculateDuration(vehicle.entryTime, now);
        const runningFee = calculateFee(vehicle.type, durationData.hours);
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-family: monospace; font-weight: 700;">${vehicle.token}</td>
            <td style="font-weight: 600;">${vehicle.vehicleNumber}</td>
            <td><span class="badge badge-${vehicle.type.toLowerCase()}">${vehicle.type}</span></td>
            <td style="font-weight: 700; color: var(--accent-indigo);">${slot.id}</td>
            <td>${formatTime(vehicle.entryTime)}</td>
            <td>${durationData.string}</td>
            <td style="font-weight:700; color:var(--status-warning);">$${runningFee.toFixed(2)}</td>
            <td>
                <button class="btn btn-secondary" style="padding: 0.3rem 0.6rem; font-size: 0.75rem;" onclick="addSimulatedTime('${vehicle.token}')">+1 Hr</button>
                <button class="btn btn-primary" style="padding: 0.3rem 0.6rem; font-size: 0.75rem;" onclick="quickCheckout('${vehicle.token}')">Checkout</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Add simulated time to trigger hourly fare progression
function addSimulatedTime(token) {
    const searchRes = vehicleMap.get(token);
    if (searchRes.value) {
        // Shift entry time backwards by 1 hour
        const currentEntry = new Date(searchRes.value.entryTime);
        searchRes.value.entryTime = new Date(currentEntry.getTime() - 60 * 60 * 1000);
        updateActiveDurations();
        updateUI();
    }
}

// Fast forward lookup helper
function quickCheckout(token) {
    navigateTo('billing');
    document.getElementById('checkout-search-key').value = token;
    lookupVehicleForCheckout();
}

// Periodically update table rows and durations (without rewriting the entire DOM grid)
function updateRunningTimeData() {
    if (activeSection === 'dashboard') {
        updateActiveDurations();
    }
}

function updateActiveDurations() {
    const tbody = document.getElementById('active-vehicles-tbody');
    if (!tbody) return;
    
    const rows = tbody.querySelectorAll('tr');
    if (rows.length === 0 || rows[0].cells.length <= 1) return; // Empty template row
    
    rows.forEach(row => {
        const token = row.cells[0].innerText;
        const searchRes = vehicleMap.get(token);
        if (searchRes.value) {
            const vehicle = searchRes.value;
            const now = new Date();
            const durationData = calculateDuration(vehicle.entryTime, now);
            const runningFee = calculateFee(vehicle.type, durationData.hours);
            
            // Update Duration and Running Fee columns
            row.cells[5].innerText = durationData.string;
            row.cells[6].innerText = `$${runningFee.toFixed(2)}`;
        }
    });
}

// Vehicle entry submission form handler
function handleVehicleEntry(e) {
    e.preventDefault();
    
    const plateNumInput = document.getElementById('vehicle-number');
    const plateNum = plateNumInput.value.trim().toUpperCase();
    const type = document.getElementById('vehicle-type').value;
    const slotId = document.getElementById('select-slot').value;
    
    if (!plateNum || !slotId) return;
    
    // Ensure vehicle is not already parked
    const checkDup = vehicleMap.get(plateNum);
    if (checkDup.value) {
        alert(`Vehicle "${plateNum}" is already parked in slot ${checkDup.value.slot}!`);
        return;
    }
    
    // Create vehicle object
    const token = `PKT-${nextTokenNum++}`;
    const vehicleObj = {
        token,
        vehicleNumber: plateNum,
        type,
        slot: slotId,
        entryTime: new Date()
    };
    
    // Allocate Slot & update Maps
    const allocated = slotManager.allocate(slotId, vehicleObj);
    if (allocated) {
        // Save in HashMap twice (by token and by plate num) for quick lookup
        vehicleMap.put(token, vehicleObj);
        vehicleMap.put(plateNum, vehicleObj);
        
        // Log in Queue
        activityQueue.enqueue({
            type: 'Entry',
            token,
            vehicle: plateNum,
            slot: slotId,
            time: new Date()
        });
        
        totalVehiclesParked++;
        
        // Display Ticket with animation
        renderTicket(vehicleObj);
        
        // Reset Inputs
        plateNumInput.value = '';
        autoSuggestSlot();
        updateUI();
    } else {
        alert('Failed to allocate slot. It might be already occupied.');
    }
}

// Render dynamic print ticket template
function renderTicket(vehicle) {
    const container = document.getElementById('generated-ticket-container');
    container.style.display = 'block';
    
    container.innerHTML = `
        <div class="ticket">
            <div class="ticket-header">
                <h4>PARKING TOKEN</h4>
                <span>SmartPark Systems</span>
            </div>
            <div class="ticket-token">${vehicle.token}</div>
            <div class="ticket-row">
                <span>PLATE NO.</span>
                <span>${vehicle.vehicleNumber}</span>
            </div>
            <div class="ticket-row">
                <span>VEHICLE TYPE</span>
                <span>${vehicle.type}</span>
            </div>
            <div class="ticket-row">
                <span>PARKING SPOT</span>
                <span>${vehicle.slot}</span>
            </div>
            <div class="ticket-row">
                <span>ENTRY TIME</span>
                <span>${formatTime(vehicle.entryTime)}</span>
            </div>
            <div class="ticket-footer">
                Keep this ticket safe. Base tariff applies.
            </div>
        </div>
    `;
}

// Lookup vehicle for Checkout
function lookupVehicleForCheckout() {
    const searchKey = document.getElementById('checkout-search-key').value.trim().toUpperCase();
    const traceBox = document.getElementById('checkout-trace-box');
    const traceLines = document.getElementById('checkout-trace-lines');
    const receiptCard = document.getElementById('receipt-card');
    
    if (!searchKey) {
        alert('Please enter a Token ID or Vehicle Registration Number.');
        return;
    }
    
    traceBox.style.display = 'block';
    traceLines.innerHTML = '';
    receiptCard.style.display = 'none';
    
    // Query Hash Map
    const lookup = vehicleMap.get(searchKey);
    
    // Draw trace lines in debugger log
    lookup.steps.forEach(step => {
        const line = document.createElement('div');
        line.className = 'trace-line';
        line.innerText = step;
        traceLines.appendChild(line);
    });
    
    if (lookup.value) {
        // Vehicle found, populate receipt details
        activeCheckoutVehicle = lookup.value;
        const now = new Date();
        const durationData = calculateDuration(activeCheckoutVehicle.entryTime, now);
        const finalFee = calculateFee(activeCheckoutVehicle.type, durationData.hours);
        
        document.getElementById('invoice-token').innerText = activeCheckoutVehicle.token;
        document.getElementById('invoice-vehicle-num').innerText = activeCheckoutVehicle.vehicleNumber;
        
        const badge = document.getElementById('invoice-vehicle-type');
        badge.innerText = activeCheckoutVehicle.type;
        badge.className = `badge badge-${activeCheckoutVehicle.type.toLowerCase()}`;
        
        document.getElementById('invoice-slot').innerText = activeCheckoutVehicle.slot;
        document.getElementById('invoice-entry-time').innerText = formatTime(activeCheckoutVehicle.entryTime);
        document.getElementById('invoice-exit-time').innerText = formatTime(now);
        document.getElementById('invoice-duration').innerText = durationData.string;
        document.getElementById('invoice-rate').innerText = `$${V_RATES[activeCheckoutVehicle.type].toFixed(2)}/hr`;
        document.getElementById('invoice-total').innerText = `$${finalFee.toFixed(2)}`;
        
        // Show receipt card
        receiptCard.style.display = 'block';
    } else {
        const line = document.createElement('div');
        line.className = 'trace-line';
        line.style.color = '#ef4444';
        line.innerText = `Search failed. Zero records found matching "${searchKey}".`;
        traceLines.appendChild(line);
    }
}

// Payment & Release checkout execution
function processPaymentAndRelease() {
    if (!activeCheckoutVehicle) return;
    
    const now = new Date();
    const durationData = calculateDuration(activeCheckoutVehicle.entryTime, now);
    const finalFee = calculateFee(activeCheckoutVehicle.type, durationData.hours);
    
    // 1. Release slot
    slotManager.release(activeCheckoutVehicle.slot);
    
    // 2. Remove entries from Hash Map (both keys: Token & Vehicle Number)
    vehicleMap.remove(activeCheckoutVehicle.token);
    vehicleMap.remove(activeCheckoutVehicle.vehicleNumber);
    
    // 3. Save to archived history
    const archiveObj = {
        token: activeCheckoutVehicle.token,
        vehicleNumber: activeCheckoutVehicle.vehicleNumber,
        type: activeCheckoutVehicle.type,
        slot: activeCheckoutVehicle.slot,
        entryTime: activeCheckoutVehicle.entryTime,
        exitTime: now,
        duration: durationData.string,
        fee: finalFee
    };
    parkingHistory.unshift(archiveObj); // Prepend to show latest first
    
    // 4. Update Financial stats
    dailyRevenue += finalFee;
    revenueByVehicleType[activeCheckoutVehicle.type] += finalFee;
    
    // 5. Enqueue Exit operation log
    activityQueue.enqueue({
        type: 'Exit',
        token: activeCheckoutVehicle.token,
        vehicle: activeCheckoutVehicle.vehicleNumber,
        slot: activeCheckoutVehicle.slot,
        fee: finalFee,
        time: now
    });
    
    // Reset view checkout components
    activeCheckoutVehicle = null;
    document.getElementById('checkout-search-key').value = '';
    document.getElementById('receipt-card').style.display = 'none';
    document.getElementById('checkout-trace-box').style.display = 'none';
    
    alert('Payment processed successfully. Space released.');
    
    navigateTo('dashboard');
}

function cancelCheckout() {
    activeCheckoutVehicle = null;
    document.getElementById('checkout-search-key').value = '';
    document.getElementById('receipt-card').style.display = 'none';
    document.getElementById('checkout-trace-box').style.display = 'none';
}

// Query search parser on Search Tab
function searchVehicleQuery() {
    const key = document.getElementById('search-key-input').value.trim().toUpperCase();
    const traceBox = document.getElementById('search-trace-box');
    const resultCard = document.getElementById('search-result-card');
    
    if (!key) {
        alert('Please enter a Token ID or Vehicle Number.');
        return;
    }
    
    traceBox.innerHTML = '';
    resultCard.style.display = 'none';
    
    // Query Map
    const lookup = vehicleMap.get(key);
    
    // Render hashing debug lines
    lookup.steps.forEach(step => {
        const line = document.createElement('div');
        line.className = 'trace-line';
        line.innerText = step;
        traceBox.appendChild(line);
    });
    
    if (lookup.value) {
        const vehicle = lookup.value;
        const now = new Date();
        const durationData = calculateDuration(vehicle.entryTime, now);
        
        document.getElementById('search-res-token').innerText = vehicle.token;
        document.getElementById('search-res-num').innerText = vehicle.vehicleNumber;
        
        const b = document.getElementById('search-res-type');
        b.innerText = vehicle.type;
        b.className = `badge badge-${vehicle.type.toLowerCase()}`;
        
        document.getElementById('search-res-slot').innerText = vehicle.slot;
        document.getElementById('search-res-entry').innerText = formatTime(vehicle.entryTime);
        document.getElementById('search-res-elapsed').innerText = durationData.string;
        
        resultCard.style.display = 'block';
    } else {
        const line = document.createElement('div');
        line.className = 'trace-line';
        line.style.color = '#ef4444';
        line.innerText = `Record not found for query "${key}" in Hash Map buckets.`;
        traceBox.appendChild(line);
    }
}

// Render Reports Page
function renderReportsDashboard() {
    // 1. Overall stats
    const stats = slotManager.getStats();
    const occupancyPercent = stats.total > 0 ? Math.round((stats.occupied / stats.total) * 100) : 0;
    
    document.getElementById('rep-occupancy-percent').innerText = `${occupancyPercent}%`;
    document.getElementById('rep-avail-num').innerText = stats.available;
    document.getElementById('rep-occup-num').innerText = stats.occupied;
    
    // 2. Revenue breakdown
    document.getElementById('rep-rev-car').innerText = `$${revenueByVehicleType.Car.toFixed(2)}`;
    document.getElementById('rep-rev-bike').innerText = `$${revenueByVehicleType.Bike.toFixed(2)}`;
    document.getElementById('rep-rev-suv').innerText = `$${revenueByVehicleType.SUV.toFixed(2)}`;
    document.getElementById('rep-rev-bus').innerText = `$${revenueByVehicleType.Bus.toFixed(2)}`;
    
    // Progress bar ratios
    const maxRev = Math.max(1, dailyRevenue); // avoid divide by zero
    document.getElementById('rep-progress-car').style.width = `${(revenueByVehicleType.Car / maxRev) * 100}%`;
    document.getElementById('rep-progress-bike').style.width = `${(revenueByVehicleType.Bike / maxRev) * 100}%`;
    document.getElementById('rep-progress-suv').style.width = `${(revenueByVehicleType.SUV / maxRev) * 100}%`;
    document.getElementById('rep-progress-bus').style.width = `${(revenueByVehicleType.Bus / maxRev) * 100}%`;
    
    // 3. Render Parking History list
    const tbody = document.getElementById('history-tbody');
    tbody.innerHTML = '';
    
    if (parkingHistory.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted);">No archived transactions found.</td></tr>`;
        return;
    }
    
    parkingHistory.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-family: monospace; font-weight:700;">${item.token}</td>
            <td style="font-weight:600;">${item.vehicleNumber}</td>
            <td><span class="badge badge-${item.type.toLowerCase()}">${item.type}</span></td>
            <td style="font-weight:700; color:var(--accent-indigo);">${item.slot}</td>
            <td>${formatTime(item.entryTime)}</td>
            <td>${formatTime(item.exitTime)}</td>
            <td>${item.duration}</td>
            <td style="font-weight:700; color:var(--status-success);">$${item.fee.toFixed(2)}</td>
        `;
        tbody.appendChild(tr);
    });
}

// Utility: calculate duration between dates
function calculateDuration(start, end) {
    const diffMs = end.getTime() - start.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const hours = diffMin / 60;
    
    const displayHours = Math.floor(diffMin / 60);
    const displayMins = diffMin % 60;
    
    let string = '';
    if (displayHours > 0) {
        string += `${displayHours}h `;
    }
    string += `${displayMins}m`;
    
    return { hours, string };
}

// Utility: calculate rate with 15-min grace period rounding
function calculateFee(type, decimalHours) {
    const rate = V_RATES[type] || 20;
    
    // Rounding policy:
    // First hour is automatically charged fully (minimum fee = rate)
    if (decimalHours <= 1.0) {
        return rate;
    }
    
    const wholeHours = Math.floor(decimalHours);
    const partialHour = decimalHours - wholeHours;
    
    // If partial hour exceeds grace period of 15 mins (0.25 hours), round up
    if (partialHour > 0.25) {
        return (wholeHours + 1) * rate;
    } else {
        return wholeHours * rate;
    }
}

// Utility: format Date timestamp
function formatTime(date) {
    if (!(date instanceof Date)) return '--';
    
    const pad = (n) => String(n).padStart(2, '0');
    const d = pad(date.getDate());
    const m = pad(date.getMonth() + 1);
    const y = date.getFullYear();
    
    let hours = date.getHours();
    const mins = pad(date.getMinutes());
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12; // 0 should be 12
    const hStr = pad(hours);
    
    return `${d}/${m}/${y} ${hStr}:${mins} ${ampm}`;
}
