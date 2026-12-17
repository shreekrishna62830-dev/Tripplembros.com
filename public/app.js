const $ = s => document.querySelector(s);
const show = (el, on = true) => el.classList.toggle("hidden", !on);

$("#year").textContent = new Date().getFullYear();

const msg = (el, text) => {
  if (el) el.textContent = text;
};

async function api(url, opts = {}) {
  const r = await fetch(url, {
    headers: { "Content-Type": "application/json", ...opts.headers },
    ...opts
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Something went wrong");
  return d;
}

$("#loginOpen").onclick = () => show($("#loginModal"));
$("#loginClose").onclick = () => show($("#loginModal"), false);

$("#loginForm").onsubmit = async e => {
  e.preventDefault();
  msg($("#loginMsg"), "Signing in...");
  try {
    const d = await api("/api/login", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(new FormData(e.target)))
    });
    show($("#loginModal"), false);
    await loadDashboard(d.user);
  } catch (x) {
    msg($("#loginMsg"), x.message);
  }
};

$("#logout").onclick = async () => {
  await api("/api/logout", { method: "POST" });
  show($("#dashboard"), false);
  $("#loginOpen").classList.remove("hidden");
};

$("#applyForm").onsubmit = async e => {
  e.preventDefault();
  msg($("#applyMsg"), "Submitting...");
  try {
    const d = await api("/api/requests", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(new FormData(e.target)))
    });
    msg($("#applyMsg"), "Request received. Your reference: " + d.ref);
    e.target.reset();
  } catch (x) {
    msg($("#applyMsg"), x.message);
  }
};

$("#trackForm").onsubmit = async e => {
  e.preventDefault();
  msg($("#trackMsg"), "Checking...");
  try {
    const ref = new FormData(e.target).get("ref");
    const d = await api("/api/track/" + encodeURIComponent(ref));
    msg($("#trackMsg"), `${d.applicant_name} · ${d.status} · Reference ${d.ref}`);
  } catch (x) {
    msg($("#trackMsg"), x.message);
  }
};

async function loadDashboard(user) {
  window.currentUser = user;
  $("#dashTitle").textContent = `${user.displayName} ${user.role.toUpperCase()} DASHBOARD`;
  show($("#dashboard"));
  $("#loginOpen").classList.add("hidden");
  show(document.querySelector(".admin-only"), user.role === "admin");
  await loadRequests();
  if (user.role === "admin") await loadStaff();
}

async function loadRequests() {
  try {
    const d = await api("/api/requests");
    $("#requestList").innerHTML = d.requests.map(r => `
      <article class="request">
        <div>
          <b>${esc(r.applicant_name)}</b>
          <small>${esc(r.ref)}</small>
          <div>${esc(r.mobile)}
          ${r.application_no ? ` · App: ${esc(r.application_no)}` : ""}
          ${r.dob ? ` · DOB: ${esc(r.dob)}` : ""}
          </div>
          <small>Submitted by: ${esc(r.staff_name || "Customer")} · ${esc(r.created_at)}</small>
          ${r.notes ? `<p>${esc(r.notes)}</p>` : ""}
        </div>
        <span class="status">${esc(r.status)}</span>
        ${window.currentUser.role === "admin" ? `
          <select data-id="${r.id}">
            <option ${r.status === "Pending" ? "selected" : ""}>Pending</option>
            <option ${r.status === "Processing" ? "selected" : ""}>Processing</option>
            <option ${r.status === "Completed" ? "selected" : ""}>Completed</option>
            <option ${r.status === "Rejected" ? "selected" : ""}>Rejected</option>
          </select>` : ""}
      </article>
    `).join("") || "<p>No requests yet.</p>";

    $("#requestList").querySelectorAll("select").forEach(s => {
      s.onchange = async () => {
        try {
          await api("/api/requests/" + s.dataset.id, {
            method: "PATCH",
            body: JSON.stringify({ status: s.value })
          });
          await loadRequests();
        } catch (e) {
          alert(e.message);
        }
      };
    });
  } catch (e) {
    msg($("#requestList"), e.message);
  }
}

async function loadStaff() {
  try {
    const d = await api("/api/staff");
    $("#staffList").innerHTML = "<h3>Staff accounts</h3>" +
      d.staff.map(s => `
        <p>${esc(s.display_name)} · ${esc(s.username)} · ${s.active ? "Active" : "Disabled"}
          <button class="ghost" data-staff="${s.id}" data-active="${s.active ? 1 : 0}">
            ${s.active ? "Disable" : "Enable"}
          </button>
        </p>
      `).join("");
  } catch (e) {
    msg($("#staffList"), e.message);
  }
}

$("#staffForm").onsubmit = async e => {
  e.preventDefault();
  try {
    await api("/api/staff", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(new FormData(e.target)))
    });
    e.target.reset();
    await loadStaff();
  } catch (x) {
    alert(x.message);
  }
};

$("#staffList").onclick = async e => {
  const b = e.target.closest("button[data-staff]");
  if (!b) return;
  await api("/api/staff/" + b.dataset.staff, {
    method: "PATCH",
    body: JSON.stringify({ active: Number(b.dataset.active) === 0 })
  });
  await loadStaff();
};

$("#refresh").onclick = loadRequests;

document.querySelectorAll(".tab").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x === b));
    show($("#requestsTab"), b.dataset.tab === "requests");
    show($("#staffTab"), b.dataset.tab === "staff");
  };
});

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

api("/api/me")
  .then(d => {
    if (d.user) {
      window.currentUser = d.user;
      loadDashboard(d.user);
    }
  })
  .catch(() => {});
