let tasksData = {};

const todo = document.querySelector("#todo");
const progress = document.querySelector("#progress");
const done = document.querySelector("#done");
const columns = [todo, progress, done];

let dragElement = null;
let isTouchDragging = false;

// Touch drag state
let touchDragItem = null;
let touchClone = null;
let longPressTimer = null;
let touchStartX = 0;
let touchStartY = 0;
let hasMoved = false;
const LONG_PRESS_DURATION = 400; // ms to trigger hold-to-drag
const MOVE_THRESHOLD = 10; // px before considering it a scroll

const dragGhost = document.getElementById("drag-ghost");

function addTask(title, desc, column) {
    const div = document.createElement("div");
    div.classList.add("task");
    div.setAttribute("draggable", "true");

    div.innerHTML = `
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(desc)}</p>
        <button class="del-btn">Delete</button>
    `;

    // Insert after heading
    const heading = column.querySelector(".heading");
    if (heading && heading.nextSibling) {
        column.insertBefore(div, heading.nextSibling);
    } else {
        column.appendChild(div);
    }

    // Desktop drag
    div.addEventListener("dragstart", (e) => {
        dragElement = div;
        div.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
    });

    div.addEventListener("dragend", () => {
        div.classList.remove("dragging");
        dragElement = null;
    });

    // Touch hold-to-drag
    addTouchDragSupport(div);

    const deleteButton = div.querySelector("button");
    deleteButton.addEventListener("click", (e) => {
        e.stopPropagation();
        div.remove();
        updateTaskCount();
    });

    return div;
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

function updateTaskCount() {
    columns.forEach(col => {
        const tasks = col.querySelectorAll(".task");
        const count = col.querySelector(".right.count");

        tasksData[col.id] = Array.from(tasks).map(t => {
            return {
                title: t.querySelector("h2").innerText,
                desc: t.querySelector("p").innerText
            };
        });

        localStorage.setItem("tasks", JSON.stringify(tasksData));
        if (count) count.innerText = tasks.length;
    });
}

// Load from localStorage
if (localStorage.getItem("tasks")) {
    const data = JSON.parse(localStorage.getItem("tasks"));
    for (const col in data) {
        const column = document.querySelector(`#${col}`);
        if (column) {
            data[col].forEach(task => {
                addTask(task.title, task.desc, column);
            });
        }
    }
    updateTaskCount();
}

// Desktop column drop zones
function addDragEventsOnColumn(column) {
    column.addEventListener("dragenter", (e) => {
        e.preventDefault();
        if (dragElement) column.classList.add("hover-over");
    });

    column.addEventListener("dragleave", (e) => {
        e.preventDefault();
        column.classList.remove("hover-over");
    });

    column.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
    });

    column.addEventListener("drop", (e) => {
        e.preventDefault();
        column.classList.remove("hover-over");
        if (dragElement) {
            const heading = column.querySelector(".heading");
            if (heading && heading.nextSibling) {
                column.insertBefore(dragElement, heading.nextSibling);
            } else {
                column.appendChild(dragElement);
            }
            updateTaskCount();
        }
    });
}

columns.forEach(addDragEventsOnColumn);

// ========== TOUCH HOLD & DRAG ==========
function addTouchDragSupport(taskElement) {
    taskElement.addEventListener("touchstart", handleTouchStart, { passive: false });
    taskElement.addEventListener("touchmove", handleTouchMove, { passive: false });
    taskElement.addEventListener("touchend", handleTouchEnd);
    taskElement.addEventListener("touchcancel", handleTouchEnd);
}

function handleTouchStart(e) {
    const touch = e.touches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    hasMoved = false;
    touchDragItem = e.currentTarget;

    // Start long press timer
    longPressTimer = setTimeout(() => {
        // Trigger hold-to-drag
        isTouchDragging = true;
        touchDragItem.classList.add("dragging");

        // Create ghost clone
        touchClone = touchDragItem.cloneNode(true);
        touchClone.classList.add("drag-ghost", "active");
        touchClone.style.width = touchDragItem.offsetWidth + "px";
        touchClone.style.position = "fixed";
        touchClone.style.left = touchStartX + "px";
        touchClone.style.top = touchStartY + "px";
        touchClone.style.transform = "rotate(3deg) scale(1.05)";
        touchClone.style.pointerEvents = "none";
        touchClone.style.zIndex = "9999";
        touchClone.style.boxShadow = "0 20px 40px rgba(0,0,0,0.2)";
        document.body.appendChild(touchClone);

        // Haptic feedback if available
        if (navigator.vibrate) navigator.vibrate(50);
    }, LONG_PRESS_DURATION);
}

function handleTouchMove(e) {
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - touchStartX);
    const dy = Math.abs(touch.clientY - touchStartY);

    if (!isTouchDragging) {
        // If moved significantly before long press, cancel drag and allow scroll
        if (dx > MOVE_THRESHOLD || dy > MOVE_THRESHOLD) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
            return; // Allow default scroll
        }
        e.preventDefault(); // Prevent scroll while waiting for long press
    } else {
        // Actively dragging
        e.preventDefault();
        if (touchClone) {
            touchClone.style.left = (touch.clientX - touchClone.offsetWidth / 2) + "px";
            touchClone.style.top = (touch.clientY - 40) + "px";
        }

        // Highlight column under finger
        columns.forEach(col => col.classList.remove("hover-over"));
        const elemBelow = document.elementFromPoint(touch.clientX, touch.clientY);
        const colBelow = elemBelow?.closest(".task-column");
        if (colBelow) colBelow.classList.add("hover-over");
    }
}

function handleTouchEnd(e) {
    clearTimeout(longPressTimer);
    longPressTimer = null;

    if (isTouchDragging && touchClone) {
        const touch = e.changedTouches[0];
        touchClone.remove();
        touchClone = null;

        // Find drop target
        touchDragItem.classList.remove("dragging");
        columns.forEach(col => col.classList.remove("hover-over"));

        const elemBelow = document.elementFromPoint(touch.clientX, touch.clientY);
        const colBelow = elemBelow?.closest(".task-column");

        if (colBelow && touchDragItem) {
            const heading = colBelow.querySelector(".heading");
            if (heading && heading.nextSibling) {
                colBelow.insertBefore(touchDragItem, heading.nextSibling);
            } else {
                colBelow.appendChild(touchDragItem);
            }
            updateTaskCount();
        }
    }

    isTouchDragging = false;
    touchDragItem = null;
}

// ========== MODAL LOGIC ==========
const toggleModalButton = document.querySelector("#toggle-modal");
const modalBg = document.querySelector(".modal .bg");
const modal = document.querySelector(".modal");
const addTaskButton = document.querySelector("#add-new-task");
const cancelModalButton = document.querySelector("#cancel-modal");
const columnSelect = document.querySelector("#task-column-select");

function openModal() {
    modal.classList.add("active");
    document.querySelector("#task-title-input").focus();
}

function closeModal() {
    modal.classList.remove("active");
    document.querySelector("#task-title-input").value = "";
    document.querySelector("#task-desk-input").value = "";
    columnSelect.value = "todo";
}

toggleModalButton.addEventListener("click", openModal);
modalBg.addEventListener("click", closeModal);
cancelModalButton.addEventListener("click", closeModal);

addTaskButton.addEventListener("click", () => {
    const taskTitle = document.querySelector("#task-title-input").value.trim();
    const taskDesc = document.querySelector("#task-desk-input").value.trim();
    const selectedColumn = document.querySelector(`#${columnSelect.value}`);

    if (!taskTitle) {
        document.querySelector("#task-title-input").style.borderColor = "#ff3b30";
        setTimeout(() => {
            document.querySelector("#task-title-input").style.borderColor = "";
        }, 1000);
        return;
    }

    addTask(taskTitle, taskDesc, selectedColumn);
    updateTaskCount();
    closeModal();
});

// Allow Enter key in title to submit
document.querySelector("#task-title-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") addTaskButton.click();
});