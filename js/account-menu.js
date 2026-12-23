import {
  auth,
  db,
  onAuthStateChanged,
  signOut,
  updateProfile,
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "./firebase-contact.js";
import { updatePassword } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";


// Navbar mobile pada halaman akun (halaman ini tidak memuat script.js).
if (/\/akun\/?$/.test(window.location.pathname)) {
  const mobileButton = document.querySelector(".menu-btn");
  const mobileMenu = document.querySelector(".nav-menu");
  if (mobileButton && mobileMenu) {
    mobileButton.addEventListener("click", () => {
      mobileMenu.classList.toggle("active");
      mobileButton.innerHTML = mobileMenu.classList.contains("active")
        ? '<i class="fas fa-xmark"></i>'
        : '<i class="fas fa-bars"></i>';
    });
  }
}

const slot = document.getElementById("accountMenuSlot");
if (slot) {
  slot.innerHTML = `
    <div class="account-dropdown">
      <button type="button" class="account-trigger" id="accountTrigger" aria-expanded="false">
        <i class="fas fa-user"></i>
        <span id="accountTriggerName">Akun</span>
        <i class="fas fa-chevron-down account-chevron"></i>
      </button>
      <div class="account-dropdown-panel" id="accountDropdownPanel" hidden>
        <button type="button" id="aboutAccountLink"><i class="fas fa-user-gear"></i> Profil & Pengaturan</button>
        <button type="button" id="accountLogout"><i class="fas fa-right-from-bracket"></i> Logout</button>
        <a href="../akun/" id="accountLoginLink" hidden><i class="fas fa-right-to-bracket"></i> Login / Daftar</a>
      </div>
    </div>
  `;

  const trigger = document.getElementById("accountTrigger");
  const panel = document.getElementById("accountDropdownPanel");
  const name = document.getElementById("accountTriggerName");
  const about = document.getElementById("aboutAccountLink");
  const changeOpen = document.getElementById("changePasswordOpen");
  const logout = document.getElementById("accountLogout");
  const loginLink = document.getElementById("accountLoginLink");
  const isNested = /\/(tentang|menu|kontak|pembayaran|akun)\/?$/.test(window.location.pathname);
  loginLink.href = isNested ? "../akun/" : "akun/";

  const closePanel = () => {
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  };

  trigger.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    trigger.setAttribute("aria-expanded", String(!panel.hidden));
  });

  document.addEventListener("click", event => {
    if (!slot.contains(event.target)) closePanel();
  });

  onAuthStateChanged(auth, user => {
    name.textContent = user
        ? (user.displayName || user.email?.split("@")[0] || "Customer")
        : "Akun";

    // Jika belum login
    about.hidden = !user;
    logout.hidden = !user;

    // Login hanya muncul ketika belum login
    loginLink.hidden = !!user;
});
  
about.addEventListener("click", async () => {
  const user = auth.currentUser;
  if (!user) return;

  closePanel();

  let box = document.getElementById("accountSettingsBox");

  if (box) {
    box.remove();
  }

  box = document.createElement("div");
  box.id = "accountSettingsBox";
  box.className = "account-settings-overlay";

  box.innerHTML = `
    <div class="account-settings-card">

      <button type="button" class="settings-close" id="settingsClose">
        &times;
      </button>

      <h2>Profil & Pengaturan</h2>
      <p>Kelola informasi akun Sheilatte kamu.</p>

      <form id="profileSettingsForm">

        <h3>Informasi Profil</h3>

        <label for="profileName">Nama Lengkap</label>
        <input
          id="profileName"
          type="text"
          placeholder="Nama lengkap"
          required
        >

        <label>Email</label>
        <input
          type="email"
          value="${user.email || ""}"
          disabled
        >

        <label for="profileAddress">Alamat</label>
        <textarea
          id="profileAddress"
          placeholder="Masukkan alamat kamu"
        ></textarea>

        <label for="profileLanguage">Bahasa</label>
        <select id="profileLanguage">
          <option value="id">Bahasa Indonesia</option>
          <option value="en">English</option>
        </select>

        <hr>

        <h3>Keamanan Akun</h3>

        <label for="profilePassword">Password Baru</label>
        <input
          id="profilePassword"
          type="password"
          minlength="6"
          autocomplete="new-password"
          placeholder="Kosongkan jika tidak ingin mengganti"
        >

        <label for="profilePasswordConfirm">Konfirmasi Password</label>
        <input
          id="profilePasswordConfirm"
          type="password"
          minlength="6"
          autocomplete="new-password"
          placeholder="Ulangi password baru"
        >

        <p id="settingsMessage" role="status"></p>

        <button type="submit" class="settings-save">
          Simpan Perubahan
        </button>

      </form>
    </div>
  `;

  document.body.appendChild(box);

  const message = box.querySelector("#settingsMessage");
  const form = box.querySelector("#profileSettingsForm");

  box.querySelector("#settingsClose").addEventListener("click", () => {
    box.remove();
  });

  box.addEventListener("click", event => {
    if (event.target === box) box.remove();
  });

  // Ambil data profil dari Firestore
  try {
    const profileRef = doc(db, "users", user.uid);
    const profileSnapshot = await getDoc(profileRef);

    const profile = profileSnapshot.exists()
      ? profileSnapshot.data()
      : {};

    box.querySelector("#profileName").value =
      user.displayName || profile.nama || "";

    box.querySelector("#profileAddress").value =
      profile.alamat || "";

    box.querySelector("#profileLanguage").value =
      profile.bahasa || "id";

  } catch (error) {
    console.error("Gagal mengambil profil:", error);
    message.textContent = "Data profil gagal dimuat.";
  }

  // Simpan perubahan profil
  form.addEventListener("submit", async event => {
    event.preventDefault();

    const nama = box.querySelector("#profileName").value.trim();
    const alamat = box.querySelector("#profileAddress").value.trim();
    const bahasa = box.querySelector("#profileLanguage").value;
    const password = box.querySelector("#profilePassword").value;
    const confirmPassword =
      box.querySelector("#profilePasswordConfirm").value;

    if (!nama) {
      message.textContent = "Nama tidak boleh kosong.";
      return;
    }

    if (password && password.length < 6) {
      message.textContent = "Password minimal 6 karakter.";
      return;
    }

    if (password !== confirmPassword) {
      message.textContent = "Konfirmasi password tidak sama.";
      return;
    }

    const saveButton = form.querySelector(".settings-save");
    saveButton.disabled = true;
    saveButton.textContent = "Menyimpan...";

    try {
      // Perbarui nama di Firebase Authentication
      await updateProfile(user, {
        displayName: nama
      });

      // Simpan informasi tambahan ke Firestore
      await setDoc(doc(db, "users", user.uid), {
        nama: nama,
        alamat: alamat,
        bahasa: bahasa,
        updatedAt: serverTimestamp()
      }, { merge: true });

      // Perbarui password jika diisi
      if (password) {
        await updatePassword(user, password);
      }

      // Perbarui nama pada navbar
      const triggerName =
        document.getElementById("accountTriggerName");

      if (triggerName) {
        triggerName.textContent = nama;
      }

      message.textContent = "Profil berhasil diperbarui!";
      message.style.color = "#218838";

      form.querySelector("#profilePassword").value = "";
      form.querySelector("#profilePasswordConfirm").value = "";

    } catch (error) {
      console.error("Gagal memperbarui profil:", error);

      message.textContent =
        error.code === "auth/requires-recent-login"
          ? "Untuk mengganti password, silakan login ulang terlebih dahulu."
          : "Gagal menyimpan perubahan. Silakan coba lagi.";

      message.style.color = "#c0392b";

    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Simpan Perubahan";
    }
  });
});

  logout.addEventListener("click", async () => {
    try {
        await signOut(auth);

        sessionStorage.setItem("sheilatteAuthNotice", "logout");

        window.location.href = isNested
            ? "../index.html"
            : "index.html";

    } catch (error) {
        console.error(error);
        alert("Logout gagal. Silakan coba lagi.");
    }
});
}
