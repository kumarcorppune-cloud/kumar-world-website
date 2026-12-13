
document.addEventListener("DOMContentLoaded", () => {

    // =====================================
    // KUMAR WORLD ADMIN DASHBOARD
    // =====================================

    const loginSection = document.getElementById("loginSection");
    const dashboardSection = document.getElementById("dashboardSection");

    const loginForm = document.getElementById("adminLoginForm");
    const loginMessage = document.getElementById("loginMessage");
    const loginButton = document.getElementById("loginButton");

    const logoutButton = document.getElementById("logoutButton");
    const refreshButton = document.getElementById("refreshButton");

    const searchInput = document.getElementById("searchInput");
    const tableBody = document.getElementById("enquiriesTableBody");
    const tableMessage = document.getElementById("tableMessage");

    const totalEnquiries = document.getElementById("totalEnquiries");
    const todayEnquiries = document.getElementById("todayEnquiries");

    document.getElementById("adminYear").textContent =
        new Date().getFullYear();

    let enquiries = [];

    // =====================================
    // API REQUEST HELPER
    // =====================================

    async function apiRequest(url, options = {}) {

        const response = await fetch(url, {
            ...options,
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json",
                ...options.headers
            }
        });

        const contentType = response.headers.get("content-type") || "";

        if (!contentType.includes("application/json")) {
            throw new Error("Server returned HTML instead of JSON. Check server.js.");
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Request failed.");
        }

        return data;
    }

    // =====================================
    // SHOW LOGIN / DASHBOARD
    // =====================================

    function showLogin() {
        loginSection.hidden = false;
        dashboardSection.hidden = true;
    }

    function showDashboard() {
        loginSection.hidden = true;
        dashboardSection.hidden = false;
    }

    // =====================================
    // ADMIN LOGIN
    // =====================================

    loginForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        loginMessage.textContent = "";
        loginButton.disabled = true;
        loginButton.textContent = "Signing in...";

        const username = document.getElementById("username").value.trim();
        const password = document.getElementById("password").value;

        try {

            const result = await apiRequest("/api/admin/login", {
                method: "POST",
                body: JSON.stringify({ username, password })
            });

            if (result.success) {
                loginForm.reset();
                showDashboard();
                await loadEnquiries();
            }

        } catch (error) {

            loginMessage.textContent = error.message;

        } finally {

            loginButton.disabled = false;
            loginButton.textContent = "Login to Dashboard";
        }
    });

    // =====================================
    // LOAD ENQUIRIES FROM MONGODB
    // =====================================

    async function loadEnquiries() {

        tableMessage.textContent = "Loading enquiries...";
        tableBody.innerHTML = "";

        try {

            const result = await apiRequest("/api/admin/enquiries");

            enquiries = result.enquiries || [];

            updateStatistics();
            displayEnquiries(enquiries);

            tableMessage.textContent = enquiries.length
                ? ""
                : "No customer enquiries found.";

        } catch (error) {

            tableMessage.textContent = error.message;

            if (error.message.toLowerCase().includes("unauthorized")) {
                showLogin();
            }
        }
    }

    // =====================================
    // UPDATE DASHBOARD COUNTERS
    // =====================================

    function updateStatistics() {

        totalEnquiries.textContent = enquiries.length;

        const today = new Date();

        const todaysCount = enquiries.filter((item) => {

            const date = new Date(item.createdAt);

            return date.toDateString() === today.toDateString();

        }).length;

        todayEnquiries.textContent = todaysCount;
    }

    // =====================================
    // SAFE HTML ESCAPING
    // =====================================

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, (character) => {

            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            };

            return entities[character];
        });
    }

    // =====================================
    // DISPLAY CUSTOMER ENQUIRIES
    // =====================================

    function displayEnquiries(items) {

        tableBody.innerHTML = "";

        if (!items.length) {

            tableBody.innerHTML = `
                <tr>
                    <td colspan="5">No enquiries available.</td>
                </tr>
            `;

            return;
        }

        items.forEach((item) => {

            const row = document.createElement("tr");

            const date = item.createdAt
                ? new Date(item.createdAt).toLocaleString("en-IN")
                : "Not available";

            row.innerHTML = `
                <td>${escapeHTML(item.name)}</td>
                <td>${escapeHTML(item.phone)}</td>
                <td>${escapeHTML(item.email)}</td>
                <td>${escapeHTML(date)}</td>
                <td>
                    <button
                        type="button"
                        class="delete-button"
                        data-id="${escapeHTML(item._id)}">
                        Delete
                    </button>
                </td>
            `;

            tableBody.appendChild(row);
        });
    }

    // =====================================
    // SEARCH ENQUIRIES
    // =====================================

    searchInput.addEventListener("input", () => {

        const query = searchInput.value.trim().toLowerCase();

        const filtered = enquiries.filter((item) => {

            return (
                String(item.name || "").toLowerCase().includes(query) ||
                String(item.phone || "").toLowerCase().includes(query) ||
                String(item.email || "").toLowerCase().includes(query)
            );
        });

        displayEnquiries(filtered);
    });

    // =====================================
    // DELETE ENQUIRY
    // =====================================

    tableBody.addEventListener("click", async (event) => {

        const button = event.target.closest(".delete-button");

        if (!button) return;

        const enquiryId = button.dataset.id;

        const confirmed = confirm(
            "Are you sure you want to delete this customer enquiry?"
        );

        if (!confirmed) return;

        button.disabled = true;
        button.textContent = "Deleting...";

        try {

            const result = await apiRequest(
                `/api/admin/enquiries/${encodeURIComponent(enquiryId)}`,
                { method: "DELETE" }
            );

            if (result.success) {
                await loadEnquiries();
            }

        } catch (error) {

            alert(error.message);
            button.disabled = false;
            button.textContent = "Delete";
        }
    });

    // =====================================
    // REFRESH BUTTON
    // =====================================

    refreshButton.addEventListener("click", loadEnquiries);

    // =====================================
    // ADMIN LOGOUT
    // =====================================

    logoutButton.addEventListener("click", async () => {

        try {

            await apiRequest("/api/admin/logout", {
                method: "POST",
                body: JSON.stringify({})
            });

            enquiries = [];
            searchInput.value = "";
            showLogin();

        } catch (error) {

            alert(error.message);
        }
    });

    // =====================================
    // CHECK EXISTING ADMIN SESSION
    // =====================================

    async function checkAdminSession() {

        showLogin();

        try {

            const result = await apiRequest("/api/admin/me");

            if (result.authenticated) {
                showDashboard();
                await loadEnquiries();
            }

        } catch (error) {

            showLogin();
        }
    }

    checkAdminSession();

});
