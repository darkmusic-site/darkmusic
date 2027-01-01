// CONFIGURASI FIREBASE
const firebaseConfig = {
    apiKey: "AIzaSyAgAoT8Wcdm5_eyp6o9uc0lHiDVQ91HDHI",
    authDomain: "darkmusic-9eafa.firebaseapp.com",
    projectId: "darkmusic-9eafa",
    storageBucket: "darkmusic-9eafa.firebasestorage.app",
    messagingSenderId: "194538383395",
    appId: "1:194538383395:web:6703ecea6225967df66996"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const provider = new firebase.auth.GoogleAuthProvider();

const ADMIN_EMAIL = "samsungsultra665@gmail.com";

function isAdminUser(user) {
    return Boolean(user && user.email && user.email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

// ==========================================
// HELPER CEK TANGGAL RILIS (AUTO APPROVE -> LIVE)
// ==========================================
function getTodayDateString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function resolveEffectiveReleaseStatus(releaseData) {
    const rawStatus = (releaseData.status || 'Review').trim();
    if (rawStatus.toLowerCase() === 'approve' && releaseData.releaseDate) {
        const todayStr = getTodayDateString();
        if (releaseData.releaseDate <= todayStr) {
            return 'Live';
        }
    }
    return rawStatus;
}

// ==========================================
// MONITOR STATUS LOGIN
// ==========================================
auth.onAuthStateChanged(user => {
    const landing = document.getElementById('landing-page');
    const navGuest = document.getElementById('nav-guest');
    const navUser = document.getElementById('nav-user');
    const dashboard = document.getElementById('dashboard-content');

    if (user) {
        if(landing) landing.classList.add('hidden');
        if(navGuest) navGuest.classList.add('hidden');
        if(navUser) navUser.classList.remove('hidden');
        if(dashboard) dashboard.classList.remove('hidden');
        
        document.getElementById('user-photo').src = user.photoURL;
        document.getElementById('user-name-display').innerText = user.displayName;

        const elSetEmail = document.getElementById('settings-account-email');
        const elSetUid = document.getElementById('settings-account-uid');
        if (elSetEmail) elSetEmail.innerText = user.email || '-';
        if (elSetUid) elSetUid.innerText = user.uid;

        db.collection('users').doc(user.uid).set({
            uid: user.uid,
            name: user.displayName,
            email: user.email,
            googlePhotoURL: user.photoURL,
            lastLogin: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        checkAndLockArtist(user.uid); 
        loadArtistProfile(user);

        loadMyReleases(user.uid);
        listenToBalance(user.uid);
        loadEarningsHistory(user.uid);
        loadUserAnalytics(user.uid);

        const adminLink = document.getElementById('admin-link');
        const adminLinkMobile = document.getElementById('admin-link-mobile');

        if(isAdminUser(user)) {
            if(adminLink) {
                adminLink.classList.remove('hidden');
                adminLink.style.display = 'inline-block';
            }
            if(adminLinkMobile) {
                adminLinkMobile.classList.remove('hidden');
                adminLinkMobile.style.display = 'flex';
            }
            loadAdminPanel();
        } else {
            if(adminLink) {
                adminLink.classList.add('hidden');
                adminLink.style.display = 'none';
            }
            if(adminLinkMobile) {
                adminLinkMobile.classList.add('hidden');
                adminLinkMobile.style.display = 'none';
            }
        }
    } else {
        if(landing) landing.classList.remove('hidden');
        if(navGuest) navGuest.classList.remove('hidden');
        if(navUser) navUser.classList.add('hidden');
        if(dashboard) dashboard.classList.add('hidden');
    }
});

// ==========================================
// LOGIKA HALAMAN PROFIL ARTIS & KOMPRESI LOGO 500x500
// ==========================================
let compressedAvatarBlob = null;

function compressImageTo500x500(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = function (event) {
            const img = new Image();
            img.src = event.target.result;
            img.onload = function () {
                const canvas = document.createElement('canvas');
                const targetSize = 500;
                canvas.width = targetSize;
                canvas.height = targetSize;
                const ctx = canvas.getContext('2d');

                const minSide = Math.min(img.width, img.height);
                const sx = (img.width - minSide) / 2;
                const sy = (img.height - minSide) / 2;

                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

                canvas.toBlob((blob) => {
                    if (blob) {
                        resolve({
                            blob,
                            previewUrl: canvas.toDataURL('image/jpeg', 0.82)
                        });
                    } else {
                        reject(new Error("Gagal mengompres gambar."));
                    }
                }, 'image/jpeg', 0.82);
            };
            img.onerror = () => reject(new Error("File gambar tidak valid."));
        };
        reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    });
}

async function previewAndCompressAvatar(event) {
    const file = event.target.files[0];
    const infoEl = document.getElementById('avatar-compress-info');
    const previewEl = document.getElementById('edit-avatar-preview');
    if (!file) return;

    try {
        const originalKB = (file.size / 1024).toFixed(1);
        const { blob, previewUrl } = await compressImageTo500x500(file);
        compressedAvatarBlob = blob;
        const compressedKB = (blob.size / 1024).toFixed(1);

        if (previewEl) previewEl.src = previewUrl;
        if (infoEl) {
            infoEl.classList.remove('hidden');
            infoEl.innerText = `✓ Siap diunggah: 500x500px (${originalKB} KB → terkompres ${compressedKB} KB)`;
        }
    } catch (err) {
        compressedAvatarBlob = null;
        alert(err.message);
    }
}

function loadArtistProfile(user) {
    if (!user) return;
    const defaultAvatar = user.photoURL || 'https://via.placeholder.com/110';

    db.collection('users').doc(user.uid).onSnapshot(doc => {
        const d = doc.exists ? doc.data() : {};
        const artistName = d.artistStageName || d.name || user.displayName || 'Artis VanTone';
        const avatarUrl = d.customAvatarUrl || d.photoURL || defaultAvatar;
        const phone = d.phone || '';
        const region = d.region || 'Indonesia';
        const dob = d.dob || '';
        const tiktok = d.tiktok || '';
        const legalName = d.legalName || '';
        const idType = d.idType || 'KTP';
        const idNumber = d.idNumber || '';

        const headerPhoto = document.getElementById('user-photo');
        const headerName = document.getElementById('user-name-display');
        const pageAvatar = document.getElementById('profile-page-avatar');
        const editAvatarPreview = document.getElementById('edit-avatar-preview');

        if (headerPhoto) headerPhoto.src = avatarUrl;
        if (headerName) headerName.innerText = artistName;
        if (pageAvatar) pageAvatar.src = avatarUrl;
        if (editAvatarPreview && !compressedAvatarBlob) editAvatarPreview.src = avatarUrl;

        const elHeading = document.getElementById('profile-page-heading-name');
        const elName = document.getElementById('view-artist-name');
        const elEmail = document.getElementById('view-artist-email');
        const elPhone = document.getElementById('view-artist-phone');
        const elRegion = document.getElementById('view-artist-region');
        const elDob = document.getElementById('view-artist-dob');
        const elTiktok = document.getElementById('view-artist-tiktok');
        const elLegalName = document.getElementById('view-legal-name');
        const elIdType = document.getElementById('view-id-type');
        const elIdNum = document.getElementById('view-id-number');
        const elClaim = document.getElementById('view-claim-status');

        if (elHeading) elHeading.innerText = artistName;
        if (elName) elName.innerText = artistName;
        if (elEmail) elEmail.innerText = user.email || '-';
        if (elPhone) elPhone.innerText = phone || 'Belum diisi';
        if (elRegion) elRegion.innerText = region;
        if (elDob) elDob.innerText = dob || 'Belum diisi';
        if (elTiktok) elTiktok.innerText = tiktok || 'N/A';
        if (elLegalName) elLegalName.innerText = legalName || 'Belum diisi';
        if (elIdType) elIdType.innerText = idType;
        if (elIdNum) elIdNum.innerText = idNumber || 'Belum diisi';

        if (elClaim) {
            if (legalName && idNumber) {
                elClaim.innerHTML = `<span style="color:#2ecc71; font-weight:700;">✓ Data Identitas Legal Terisi</span> — Profil artis Anda siap diverifikasi untuk klaim resmi di DSP.`;
            } else {
                elClaim.innerText = 'Lengkapi Informasi Artis dan Informasi Legal Anda untuk mengklaim dan memverifikasi profil artis resmi di seluruh platform.';
            }
        }

        const inName = document.getElementById('edit-artist-name');
        const inPhone = document.getElementById('edit-artist-phone');
        const inDob = document.getElementById('edit-artist-dob');
        const inRegion = document.getElementById('edit-artist-region');
        const inTiktok = document.getElementById('edit-artist-tiktok');
        const inLegal = document.getElementById('edit-legal-name');
        const inIdType = document.getElementById('edit-id-type');
        const inIdNum = document.getElementById('edit-id-number');

        if (inName) inName.value = artistName;
        if (inPhone) inPhone.value = phone;
        if (inDob) inDob.value = dob;
        if (inRegion) inRegion.value = region;
        if (inTiktok) inTiktok.value = tiktok;
        if (inLegal) inLegal.value = legalName;
        if (inIdType) inIdType.value = idType;
        if (inIdNum) inIdNum.value = idNumber;
    });
}

function toggleEditArtistProfile(forceEdit = null) {
    const viewBox = document.getElementById('artist-profile-view');
    const editBox = document.getElementById('artist-profile-edit');
    const btnEditTop = document.getElementById('btn-toggle-edit-profile');
    if (!viewBox || !editBox) return;

    const showEdit = (forceEdit !== null) ? forceEdit : editBox.classList.contains('hidden');
    if (showEdit) {
        viewBox.classList.add('hidden');
        editBox.classList.remove('hidden');
        if (btnEditTop) btnEditTop.classList.add('hidden');
    } else {
        editBox.classList.add('hidden');
        viewBox.classList.remove('hidden');
        if (btnEditTop) btnEditTop.classList.remove('hidden');
        compressedAvatarBlob = null;
        const fileInput = document.getElementById('edit-avatar-file');
        const infoEl = document.getElementById('avatar-compress-info');
        if (fileInput) fileInput.value = '';
        if (infoEl) infoEl.classList.add('hidden');
    }
}

async function saveArtistProfile() {
    const user = auth.currentUser;
    if (!user) return alert("Silakan login terlebih dahulu!");

    const artistStageName = document.getElementById('edit-artist-name').value.trim();
    const phone = document.getElementById('edit-artist-phone').value.trim();
    const dob = document.getElementById('edit-artist-dob').value;
    const region = document.getElementById('edit-artist-region').value.trim() || 'Indonesia';
    const tiktok = document.getElementById('edit-artist-tiktok').value.trim();
    const legalName = document.getElementById('edit-legal-name').value.trim();
    const idType = document.getElementById('edit-id-type').value;
    const idNumber = document.getElementById('edit-id-number').value.trim();

    const btnSave = document.getElementById('btn-save-artist-profile');
    const statusText = document.getElementById('profile-save-status');

    if (!artistStageName) {
        return alert("Nama Artis tidak boleh kosong!");
    }

    if (btnSave) {
        btnSave.disabled = true;
        btnSave.innerText = "Menyimpan...";
    }
    if (statusText) {
        statusText.classList.remove('hidden');
        statusText.innerText = "Memproses penyimpanan data profil...";
    }

    try {
        const updatePayload = {
            uid: user.uid,
            email: user.email,
            artistStageName,
            phone,
            dob,
            region,
            tiktok,
            legalName,
            idType,
            idNumber,
            profileUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        if (compressedAvatarBlob) {
            if (statusText) statusText.innerText = "Mengunggah foto profil 500x500px ke Cloudinary...";
            const urlCloudinary = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/upload`;
            const formData = new FormData();
            formData.append("file", compressedAvatarBlob, `avatar_${user.uid}_500x500.jpg`);
            formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
            formData.append("resource_type", "image");

            const res = await fetch(urlCloudinary, { method: "POST", body: formData });
            const data = await res.json();
            if (!data.secure_url) throw new Error("Gagal mengunggah foto profil ke Cloudinary.");

            updatePayload.customAvatarUrl = data.secure_url;
            updatePayload.photoURL = data.secure_url;
        }

        if (statusText) statusText.innerText = "Menyimpan permanen ke database VanTone...";
        await db.collection('users').doc(user.uid).set(updatePayload, { merge: true });

        compressedAvatarBlob = null;
        alert("✅ Profil Artis, Foto 500x500, dan Informasi Legal berhasil disimpan secara permanen!");
        toggleEditArtistProfile(false);
    } catch (e) {
        alert("Gagal menyimpan profil: " + e.message);
    } finally {
        if (btnSave) {
            btnSave.disabled = false;
            btnSave.innerText = "Simpan Perubahan";
        }
        if (statusText) statusText.classList.add('hidden');
    }
}

// ==========================================
// LOGIKA LOCK NAMA ARTIS
// ==========================================
function checkAndLockArtist(uid) {
    const inputArtis = document.getElementById('artist-name');
    const txtInfoKunci = document.getElementById('info-artist-locked');

    if (!inputArtis) return;

    db.collection('releases')
        .where('uid', '==', uid)
        .onSnapshot(snap => {
            let approvedArtistName = "";

            snap.forEach(doc => {
                const d = doc.data();
                if (d.status === 'Approve' || d.status === 'Live') {
                    approvedArtistName = d.artist;
                }
            });

            if (approvedArtistName !== "") {
                inputArtis.value = approvedArtistName;
                inputArtis.disabled = true;
                if (txtInfoKunci) txtInfoKunci.classList.remove('hidden');
            } else {
                inputArtis.disabled = false;
                if (txtInfoKunci) txtInfoKunci.classList.add('hidden');
            }
        });
}

// ==========================================
// SALDO & WITHDRAW LOGIC
// ==========================================
function listenToBalance(uid) {
    db.collection("users").doc(uid).onSnapshot(doc => {
        const bal = doc.exists ? (doc.data().balance || 0) : 0;
        const elBalWd = document.getElementById('user-balance-wd');
        if (elBalWd) elBalWd.innerText = bal.toFixed(2);
    });
}

async function requestWithdraw() {
    const user = auth.currentUser;
    if (!user) return alert("Silakan login terlebih dahulu!");
    
    const elName = document.getElementById('wd-paypal-name');
    const elEmail = document.getElementById('wd-paypal-email');
    const elBalance = document.getElementById('user-balance-wd');

    if (!elName || !elEmail || !elBalance) {
        alert("Sistem Error: Elemen input tidak ditemukan di HTML.");
        return;
    }

    const paypalName = elName.value.trim();
    const paypalEmail = elEmail.value.trim().toLowerCase();
    const currentBalance = parseFloat(elBalance.innerText) || 0;

    if (!paypalName || !paypalEmail) {
        alert("⚠️ Mohon lengkapi Nama Pemilik dan Email PayPal!");
        return;
    }

    const nameRegex = /^[a-zA-Z\s.'-]{3,}$/;
    if (!nameRegex.test(paypalName)) {
        elName.focus();
        alert("⚠️ Nama Pemilik Akun PayPal tidak valid! Masukkan nama lengkap sesuai akun PayPal Anda (minimal 3 huruf).");
        return;
    }

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(paypalEmail)) {
        elEmail.focus();
        alert("⚠️ Format Alamat Email PayPal tidak valid! Contoh yang benar: nama@gmail.com");
        return;
    }

    if (currentBalance <= 0) {
        alert("Saldo Anda $0.00. Tidak ada saldo untuk ditarik.");
        return;
    }

    const confirmMsg = `Konfirmasi Penarikan:\n\nNama Pemilik: ${paypalName}\nEmail PayPal: ${paypalEmail}\nJumlah: $${currentBalance.toFixed(2)}\n\nHarap cek kembali. Kesalahan input data bukan tanggung jawab kami. Lanjutkan?`;

    if (confirm(confirmMsg)) {
        try {
            await db.collection('withdrawals').add({
                uid: user.uid,
                email: user.email,
                paypalName: paypalName,
                paypalEmail: paypalEmail,
                amount: currentBalance,
                status: 'Pending',
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });

            await db.collection('users').doc(user.uid).set({ 
                balance: 0 
            }, { merge: true });

            alert("Permintaan penarikan berhasil dikirim!");
            elName.value = "";
            elEmail.value = "";
            showSection('earnings-history');
            switchAnalyticsTab('revenue');
        } catch (e) { 
            console.error("Firebase Error:", e);
            alert("Gagal memproses penarikan: " + e.message); 
        }
    }
}

// ==========================================
// RIWAYAT PENDAPATAN
// ==========================================
function loadEarningsHistory(uid) {
    const tableBody = document.getElementById('earnings-table-body');
    if (!tableBody) return;

    db.collection('withdrawals')
        .where('uid', '==', uid)
        .onSnapshot(snap => {
            tableBody.innerHTML = "";
            if (snap.empty) {
                tableBody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:30px; color:#999;">Belum ada riwayat penarikan.</td></tr>`;
                return;
            }

            let docs = [];
            snap.forEach(doc => docs.push({ id: doc.id, ...doc.data() }));
            
            docs.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));

            docs.forEach(d => {
                const date = d.timestamp ? d.timestamp.toDate().toLocaleDateString('id-ID') : '-';
                
                let dotClass = "dot-review"; 
                if (d.status === 'Paid') dotClass = "dot-live"; 
                if (d.status === 'Reject') dotClass = "dot-decline"; 

                tableBody.innerHTML += `
                    <tr>
                        <td style="font-size: 13px;">${date}</td>
                        <td>
                            <div style="font-weight:700; font-size:13px;">Tarik ke PayPal</div>
                            <div style="font-size:11px; color:#666;">${d.paypalEmail} (${d.paypalName})</div>
                        </td>
                        <td style="font-weight:800;">$${d.amount.toFixed(2)}</td>
                        <td>
                            <span class="status-dot ${dotClass}"></span>
                            <span style="font-size:12px;">${d.status || 'Pending'}</span>
                        </td>
                    </tr>
                `;
            });
        });
}

// ==========================================
// AUTH & NAV
// ==========================================
async function kirimNotifAdmin(nama, email) {
    const workerUrl = "https://vantonenotif.samsungsultra665.workers.dev/";

    try {
        await fetch(workerUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nama, email })
        });
    } catch (err) {
        console.error("Gagal kirim notif:", err);
    }
}


function login() {
    auth.signInWithPopup(provider)
        .then((result) => {
            const user = result.user;
            if (result.additionalUserInfo && result.additionalUserInfo.isNewUser) {
                kirimNotifAdmin(user.displayName || "Tanpa Nama", user.email || "-");
            }
        })
        .catch(err => alert("Gagal Login: " + err.message));
}

function logout() { 
    if(confirm("Yakin ingin keluar?")) {
        auth.signOut().then(() => location.reload()); 
    }
}
// ==========================================
// LOGIN MODAL (EMAIL + GOOGLE + LUPA PASSWORD)
// ==========================================
function login() {
    document.getElementById('login-modal').classList.remove('hidden');
}

function closeLoginModal() {
    document.getElementById('login-modal').classList.add('hidden');
}

function loginWithGoogle() {
    auth.signInWithPopup(provider)
        .then((result) => {
            const user = result.user;
            if (result.additionalUserInfo && result.additionalUserInfo.isNewUser) {
                kirimNotifAdmin(user.displayName || "Tanpa Nama", user.email || "-");
            }
            closeLoginModal();
        })
        .catch(err => alert("Gagal Login Google: " + err.message));
}

async function loginWithEmail() {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('btn-login-email');

    if (!email || !password) {
        alert("Mohon isi email dan password.");
        return;
    }

    btn.disabled = true;
    btn.innerText = "Memeriksa...";

    try {
        const userCredential = await auth.signInWithEmailAndPassword(email, password);
        const user = userCredential.user;

        await user.reload();
        if (!user.emailVerified) {
            const kirimUlang = confirm(
                "Email kamu belum diverifikasi!\n\n" +
                "Silakan cek kotak masuk/spam untuk klik link verifikasi dari VANTONE.\n" +
                "Klik OK jika ingin kami kirim ulang link verifikasi baru."
            );
            if (kirimUlang) {
                await user.sendEmailVerification();
                alert("Link verifikasi baru sudah dikirim ke " + email + ". Silakan cek inbox atau folder Spam.");
            }
            await auth.signOut();
            return;
        }

        if (typeof db !== 'undefined') {
            await db.collection('users').doc(user.uid).set({
                emailVerified: true
            }, { merge: true });
        }

        closeLoginModal();
        location.reload();
    } catch (err) {
        if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
            alert("Email atau password salah. Jika belum punya akun, silakan klik tombol 'Daftar'.");
        } else {
            alert("Gagal Masuk: " + err.message);
        }
    } finally {
        btn.disabled = false;
        btn.innerText = "Masuk dengan Email";
    }
}

async function forgotPassword() {
    const email = document.getElementById('login-email').value.trim();
    if (!email) {
        alert("Masukkan alamat email kamu di kolom Email terlebih dahulu, lalu klik 'Lupa password?'.");
        return;
    }

    try {
        await auth.sendPasswordResetEmail(email);
        alert("Link untuk mengatur ulang password sudah dikirim ke " + email + ". Silakan cek kotak masuk atau folder Spam.");
    } catch (err) {
        if (err.code === 'auth/user-not-found') {
            alert("Email tersebut belum terdaftar di VanTone.");
        } else {
            alert("Gagal mengirim reset password: " + err.message);
        }
    }
}

// ==========================================
// REGISTER EMAIL + LINK VERIFIKASI (AUTO LOGOUT)
// ==========================================
function openRegisterModal() {
    document.getElementById('register-modal').classList.remove('hidden');
    document.getElementById('register-form-area').classList.remove('hidden');
    document.getElementById('register-verify-msg').classList.add('hidden');
}

function closeRegisterModal() {
    document.getElementById('register-modal').classList.add('hidden');
}

async function registerWithEmail() {
    const artistName = document.getElementById('reg-artist-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const btn = document.getElementById('btn-register-submit');

    if (!artistName || !email || password.length < 6) {
        alert("Mohon isi Nama Artis, Email yang valid, dan Password minimal 6 karakter.");
        return;
    }

    btn.disabled = true;
    btn.innerText = "Memproses...";

    try {
        // 1. Buat akun di Firebase Auth
        const userCredential = await auth.createUserWithEmailAndPassword(email, password);
        const user = userCredential.user;

        // 2. Simpan Nama Artis ke profil Firebase Auth
        await user.updateProfile({ displayName: artistName });

        // 3. Simpan data awal ke Firestore (jika kamu pakai koleksi 'users')
        if (typeof db !== 'undefined') {
            await db.collection('users').doc(user.uid).set({
                artistStageName: artistName,
                email: email,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                emailVerified: false
            }, { merge: true });
        }

        // 4. Kirim Email Link Verifikasi (Judul: Verify your email for VANTONE)
        await user.sendEmailVerification();

        // 5. Kirim notifikasi ke Telegram Admin via Cloudflare Worker
        kirimNotifAdmin(artistName, email);

        // 6. Langsung logout agar email palsu/belum verifikasi tidak bisa masuk
        await auth.signOut();

        // 7. Tampilkan pesan cek email
        document.getElementById('register-form-area').classList.add('hidden');
        document.getElementById('register-verify-msg').classList.remove('hidden');
    } catch (err) {
        if (err.code === 'auth/email-already-in-use') {
            alert("Email ini sudah terdaftar! Silakan langsung klik tombol 'Login' (gunakan Login Google jika sebelumnya mendaftar lewat Google).");
        } else if (err.code === 'auth/invalid-email') {
            alert("Format email tidak valid. Pastikan penulisan email sudah benar.");
        } else if (err.code === 'auth/weak-password') {
            alert("Password terlalu lemah. Gunakan minimal 6 karakter.");
        } else {
            alert("Gagal Daftar: " + err.message);
        }
    } finally {
        btn.disabled = false;
        btn.innerText = "Daftar Sekarang";
    }
}

function toggleProfile(e) { e.stopPropagation(); document.getElementById('profile-dropdown').classList.toggle('active'); }

function showSection(id) {
    if (id === 'admin-panel') {
        if (!isAdminUser(auth.currentUser)) {
            alert("Akses ditolak: Halaman ini khusus Administrator.");
            return;
        }
        loadAdminPanel();
    }

    document.querySelectorAll('.dashboard').forEach(s => s.classList.add('hidden'));

    const target = document.getElementById(id);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.nav-user-links a').forEach(a => a.classList.remove('nav-active'));
    if (id === 'library') {
        document.getElementById('nav-btn-rilis')?.classList.add('nav-active');
    } else if (id === 'earnings-history') {
        document.getElementById('nav-btn-analitik')?.classList.add('nav-active');
        refreshAnalyticsViews();
    } else if (id === 'withdraw') {
        document.getElementById('nav-btn-penghasilan')?.classList.add('nav-active');
    } else if (id === 'admin-panel') {
        document.getElementById('admin-link')?.classList.add('nav-active');
    }
    
    const dropdown = document.getElementById('profile-dropdown');
    if(dropdown) dropdown.classList.remove('active');
    window.scrollTo(0,0);
}

function showUploadForm() { 
    document.getElementById('upload-teaser').classList.add('hidden'); 
    document.getElementById('real-upload-form').classList.remove('hidden'); 
    document.getElementById('real-upload-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function hideUploadForm() { 
    document.getElementById('upload-teaser').classList.remove('hidden'); 
    document.getElementById('real-upload-form').classList.add('hidden'); 
}


// ==========================================
// RILIS & TABEL DENGAN PAGINASI 10 LAGU + AUTO APPROVE -> LIVE
// ==========================================
const CLOUDINARY_CLOUD_NAME = "dqb0x46ny";
const CLOUDINARY_UPLOAD_PRESET = "Vantone_preset"; 

let allUserReleases = [];
let currentReleasePage = 1;
const RELEASES_PER_PAGE = 10;

function validateImageResolution(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = function (e) {
            const image = new Image();
            image.src = e.target.result;
            image.onload = function () {
                if (this.width < 3000 || this.height < 3000) {
                    resolve(false);
                } else {
                    resolve(true);
                }
            };
        };
    });
}

async function distribute() {
    const audioInput = document.getElementById('audio-file');
    const artworkInput = document.getElementById('artwork-file');
    const title = document.getElementById('song-title').value.trim();
    const titleLanguage = document.getElementById('title-language') ? document.getElementById('title-language').value : 'Indonesian';
    const artist = document.getElementById('artist-name').value.trim();
    const performerRole = document.getElementById('performer-role') ? document.getElementById('performer-role').value : 'Vocals';
    
    const writer = document.getElementById('song-writer') ? document.getElementById('song-writer').value.trim() : '';
    const producer = document.getElementById('song-producer') ? document.getElementById('song-producer').value.trim() : '';
    
    const genre = document.getElementById('genre').value;
    const releaseDate = document.getElementById('release-date').value;
    const lyricsLanguage = document.getElementById('lyrics-language') ? document.getElementById('lyrics-language').value : 'Indonesian';
    const explicitContent = document.getElementById('explicit-content') ? document.getElementById('explicit-content').value : 'No';
    const songLyrics = (lyricsLanguage === 'Instrumental' || !document.getElementById('song-lyrics'))
        ? ''
        : document.getElementById('song-lyrics').value.trim();
    const aiCover = document.getElementById('ai-cover') ? document.getElementById('ai-cover').checked : false;
    const aiAudio = document.getElementById('ai-audio') ? document.getElementById('ai-audio').checked : false;
    const stores = Array.from(document.querySelectorAll('.store-cb:checked')).map(cb => cb.value);
    
    const errorDimen = document.getElementById('error-artwork-dimen');
    const progressContainer = document.getElementById('upload-progress-container');
    const progressBar = document.getElementById('upload-progress-bar');
    const statusText = document.getElementById('upload-status-text');
    const btn = document.getElementById('btn-submit');
    const checkCopyright = document.getElementById('check-copyright');
    const checkRoyalty = document.getElementById('check-royalty');

    if (!checkCopyright?.checked || !checkRoyalty?.checked) {
        alert("⚠️ Maaf, Anda wajib mencentang semua kotak persetujuan legalitas dan bagi hasil sebelum mengirim rilis!");
        return;
    }

    if(!audioInput.files[0] || !artworkInput.files[0] || !title || !artist || !writer || !producer || stores.length === 0) {
        return alert("Mohon lengkapi semua data, termasuk Penulis dan Produser, sebelum mengunggah!");
    }

    const audioFile = audioInput.files[0];
    const artworkFile = artworkInput.files[0];

    if(errorDimen) errorDimen.classList.add('hidden');
    const isImageValid = await validateImageResolution(artworkFile);
    if (!isImageValid) {
        if(errorDimen) errorDimen.classList.remove('hidden');
        alert("Gagal: Ukuran artwork Anda tidak memenuhi standar minimal 3000x3000px.");
        return;
    }

    btn.disabled = true;
    btn.innerText = "Memproses Pengunggahan...";
    if(progressContainer) progressContainer.classList.remove('hidden');
    if(statusText) statusText.classList.remove('hidden');

    try {
        const urlCloudinary = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/upload`;

        statusText.innerText = "Mengunggah file audio MP3 ke Cloudinary...";
        if(progressBar) progressBar.style.width = "30%";

        const formDataAudio = new FormData();
        formDataAudio.append("file", audioFile);
        formDataAudio.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
        formDataAudio.append("resource_type", "video"); 

        const resAudio = await fetch(urlCloudinary, { method: "POST", body: formDataAudio });
        const dataAudio = await resAudio.json();
        
        if(!dataAudio.secure_url) throw new Error("Gagal mengunggah audio ke Cloudinary");
        const audioUrl = dataAudio.secure_url;

        statusText.innerText = "Mengunggah file Artwork Cover ke Cloudinary...";
        if(progressBar) progressBar.style.width = "70%";

        const formDataArtwork = new FormData();
        formDataArtwork.append("file", artworkFile);
        formDataArtwork.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
        formDataArtwork.append("resource_type", "image");

        const resArtwork = await fetch(urlCloudinary, { method: "POST", body: formDataArtwork });
        const dataArtwork = await resArtwork.json();

        if(!dataArtwork.secure_url) throw new Error("Gagal mengunggah artwork ke Cloudinary");
        const artworkUrl = dataArtwork.secure_url;

        statusText.innerText = "Menyimpan data rilis ke sistem VanTone...";
        if(progressBar) progressBar.style.width = "90%";

        await db.collection('releases').add({
            uid: auth.currentUser.uid,
            email: auth.currentUser.email,
            title, 
            titleLanguage,
            artist, 
            performerRole,
            writer,
            producer,
            audioLink: audioUrl,     
            artworkLink: artworkUrl, 
            stores, 
            genre, 
            releaseDate,
            lyricsLanguage,
            explicitContent,
            lyrics: songLyrics,
            aiCover,
            aiAudio,
            status: 'Review',
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });

        if(progressBar) progressBar.style.width = "100%";
        alert("Lagu dan Artwork berhasil diajukan!");
        location.reload();

    } catch(e) {
        console.error(e);
        alert("Terjadi kesalahan saat mengunggah file: " + e.message);
        btn.disabled = false;
        btn.innerText = "AJUKAN DISTRIBUSI";
        if(progressContainer) progressContainer.classList.add('hidden');
        if(statusText) statusText.classList.add('hidden');
    }
}

function loadMyReleases(uid) {
    db.collection('releases').where('uid', '==', uid).onSnapshot(snap => {
        const countEl = document.getElementById('total-release-count');
        if (countEl) countEl.innerText = snap.size;

        let list = [];
        snap.forEach(doc => {
            const d = doc.data();
            const docId = doc.id;
            const effectiveStatus = resolveEffectiveReleaseStatus(d);
            const statusLagu = effectiveStatus.toLowerCase();

            if ((d.status || '').toLowerCase() === 'approve' && effectiveStatus === 'Live') {
                db.collection('releases').doc(docId).update({ status: 'Live' });
            }

            if (d.isNewStatus === true) {
                db.collection('releases').doc(docId).update({ isNewStatus: false });

                if (statusLagu === 'approve') {
                    alert(`🎉 Horey.. lagu anda "${d.title}" berhasil di approve, dan akan otomatis Live pada tanggal rilis ${d.releaseDate || 'yang dijadwalkan'}!`);
                } else if (statusLagu === 'live') {
                    alert(`🎉 Selamat! Lagu Anda "${d.title}" kini sudah LIVE di seluruh platform musik dunia!`);
                } else if (statusLagu === 'decline') {
                    alert(`⚠️ Perhatian: Maaf, pengajuan lagu Anda yang berjudul "${d.title}" ditolak oleh tim kurator VanTone Store.`);
                }
            }

            list.push({ id: docId, ...d, effectiveStatus });
        });

        list.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
        allUserReleases = list;

        const totalPages = Math.max(1, Math.ceil(allUserReleases.length / RELEASES_PER_PAGE));
        if (currentReleasePage > totalPages) currentReleasePage = totalPages;

        renderReleasesPage();
    });
}

function changeReleasePage(delta) {
    const totalPages = Math.max(1, Math.ceil(allUserReleases.length / RELEASES_PER_PAGE));
    const nextPage = currentReleasePage + delta;
    if (nextPage < 1 || nextPage > totalPages) return;
    currentReleasePage = nextPage;
    renderReleasesPage();
}

function renderReleasesPage() {
    const body = document.getElementById('my-release-body');
    const paginationBar = document.getElementById('release-pagination-bar');
    const summaryEl = document.getElementById('release-pagination-summary');
    const indicatorEl = document.getElementById('release-page-indicator');
    const btnPrev = document.getElementById('btn-prev-release-page');
    const btnNext = document.getElementById('btn-next-release-page');

    if (!body) return;
    body.innerHTML = "";

    const totalItems = allUserReleases.length;

    if (totalItems === 0) {
        body.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:34px 16px; color:#888;">Belum ada rilisan lagu. Klik tombol <strong>+ Buat Rilis Baru</strong> di bawah untuk mulai merilis lagu pertama Anda.</td></tr>`;
        if (paginationBar) paginationBar.classList.add('hidden');
        return;
    }

    const startIndex = (currentReleasePage - 1) * RELEASES_PER_PAGE;
    const endIndex = Math.min(startIndex + RELEASES_PER_PAGE, totalItems);
    const pageItems = allUserReleases.slice(startIndex, endIndex);

    pageItems.forEach(d => {
        const docId = d.id;
        const statusDisplay = d.effectiveStatus || d.status || 'Review';
        const statusLagu = statusDisplay.toLowerCase();
        const thumbUrl = d.artworkLink || 'https://via.placeholder.com/44?text=♪';

        let dotClass = "dot-review"; 
        let statusBadgeHTML = `<span class="status-dot ${dotClass}"></span><span style="font-size:12px; text-transform: capitalize;">${statusDisplay}</span>`;

        if (statusLagu === 'live') {
            dotClass = "dot-live";
            statusBadgeHTML = `<span style="background:rgba(34,197,94,0.16); border:1px solid #22c55e; color:#4ade80; padding:3px 10px; border-radius:99px; font-size:11px; font-weight:800;">● Live</span>`;
        } else if (statusLagu === 'approve') {
            dotClass = "dot-live";
            statusBadgeHTML = `<span style="background:rgba(34,197,94,0.16); border:1px solid #22c55e; color:#4ade80; padding:3px 10px; border-radius:99px; font-size:11px; font-weight:800;">✓ Approve (Live ${d.releaseDate || ''})</span>`;
        } else if (statusLagu === 'decline') {
            dotClass = "dot-decline";
            statusBadgeHTML = `<span class="status-dot ${dotClass}"></span><span style="font-size:12px; color:#f87171; font-weight:700;">Decline</span>`;
        }

        const aiBadge = (d.aiAudio || d.aiCover)
            ? `<span style="background:#262626; color:#ff759f; font-size:10px; padding:2px 6px; border-radius:4px; margin-left:6px;">AI Tag</span>`
            : "";

        let actionHTML = "-";
        if (statusLagu === 'live' || statusLagu === 'approve') {
            actionHTML = `
                <button onclick="lihatMetadataArtis('${docId}')" style="background:#e2e8f0; color:#1e293b; border:none; padding:4px 10px; border-radius:6px; cursor:pointer; font-size:11px; font-weight:700;">
                    📄 Lihat Data
                </button>
            `;
        } else if (statusLagu === 'decline') {
            const safeTitle = (d.title || '').replace(/'/g, "\\'");
            actionHTML = `
                <button onclick="hapusRilisDecline('${docId}', '${safeTitle}')" style="background:#fee2e2; color:#ef4444; border:none; padding:4px 8px; border-radius:6px; cursor:pointer; font-size:11px; display:inline-flex; align-items:center; justify-content:center;" title="Hapus Lagu Ini">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                </button>
            `;
        }

        body.innerHTML += `
            <tr>
                <td>
                    <div style="display:flex; align-items:center; gap:10px;">
                        <img src="${thumbUrl}" alt="Cover" style="width:40px; height:40px; border-radius:8px; object-fit:cover; border:1px solid #2a2a2a; flex-shrink:0;">
                        <div>
                            <div style="font-weight:700; color:#fff;">${d.title} ${aiBadge}</div>
                            <div style="font-size:11px; color:#888;">${d.artist}</div>
                        </div>
                    </div>
                </td>
                <td style="color:#aaa; font-weight:600;">1</td>
                <td style="white-space:nowrap;">${d.releaseDate || "-"}</td>
                <td style="white-space:nowrap;">${statusBadgeHTML}</td>
                <td>${actionHTML}</td>
            </tr>`;
    });

    if (totalItems > RELEASES_PER_PAGE && paginationBar) {
        paginationBar.classList.remove('hidden');
        const totalPages = Math.ceil(totalItems / RELEASES_PER_PAGE);
        if (summaryEl) summaryEl.innerText = `Menampilkan ${startIndex + 1}-${endIndex} dari ${totalItems} lagu`;
        if (indicatorEl) indicatorEl.innerText = `${endIndex}/${totalItems}`;
        if (btnPrev) btnPrev.disabled = currentReleasePage <= 1;
        if (btnNext) btnNext.disabled = currentReleasePage >= totalPages;
    } else if (paginationBar) {
        paginationBar.classList.add('hidden');
    }
}

// ==========================================
// ADMIN PANEL TERPADU + EDIT DATA ANALITIK / ROYALTI LAMA
// ==========================================
let adminAllUsers = [];
let adminAllReleases = [];
let adminAllAnalytics = [];
let adminSelectedArtistUid = null;
let adminArtistSearchQuery = "";

function loadAdminPanel() {
    if (!isAdminUser(auth.currentUser)) return;

    db.collection('users').onSnapshot(snap => {
        let users = [];
        snap.forEach(doc => {
            const u = doc.data();
            users.push({ uid: u.uid || doc.id, ...u });
        });
        adminAllUsers = users;
        populateAdminArtistDropdowns();
        renderAdminArtistCards();
        renderAdminAnalyticsHistory();
    });

    db.collection('releases').orderBy('timestamp', 'desc').onSnapshot(snap => {
        let releases = [];
        snap.forEach(doc => {
            const d = doc.data();
            const effectiveStatus = resolveEffectiveReleaseStatus(d);
            if ((d.status || '').toLowerCase() === 'approve' && effectiveStatus === 'Live') {
                db.collection('releases').doc(doc.id).update({ status: 'Live' });
            }
            releases.push({ id: doc.id, ...d, effectiveStatus });
        });
        adminAllReleases = releases;
        populateAdminArtistDropdowns();
        onAdminAnalyticsArtistChange();
        renderAdminArtistCards();
        renderAdminFilteredReleases();
    });

    db.collection('analytics').onSnapshot(snap => {
        let entries = [];
        snap.forEach(doc => entries.push({ id: doc.id, ...doc.data() }));
        entries.sort((a, b) => getEntryDateObj(b) - getEntryDateObj(a));
        adminAllAnalytics = entries;
        renderAdminAnalyticsHistory();
    });
}

function populateAdminArtistDropdowns() {
    const balSelect = document.getElementById('admin-balance-artist-select');
    const anaSelect = document.getElementById('admin-analytics-artist-select');
    const histFilter = document.getElementById('admin-history-artist-filter');
    if (!balSelect || !anaSelect) return;

    const prevBal = balSelect.value;
    const prevAna = anaSelect.value;
    const prevHist = histFilter ? histFilter.value : 'ALL';

    let optionsHtml = `<option value="">-- Pilih Nama Artis --</option>`;
    let filterOptionsHtml = `<option value="ALL">Semua Artis (${adminAllUsers.length})</option>`;

    adminAllUsers.forEach(u => {
        const displayName = u.artistStageName || u.name || u.email || u.uid;
        const releaseCount = adminAllReleases.filter(r => r.uid === u.uid).length;
        optionsHtml += `<option value="${u.uid}">${displayName} (${releaseCount} Rilis) — ${u.email || ''}</option>`;
        filterOptionsHtml += `<option value="${u.uid}">${displayName} — ${u.email || ''}</option>`;
    });

    balSelect.innerHTML = optionsHtml;
    anaSelect.innerHTML = optionsHtml;
    if (histFilter) histFilter.innerHTML = filterOptionsHtml;

    if (prevBal) balSelect.value = prevBal;
    if (prevAna) anaSelect.value = prevAna;
    if (histFilter && prevHist) histFilter.value = prevHist;
}

function renderAdminAnalyticsHistory() {
    const tbody = document.getElementById('admin-analytics-history-body');
    const filterEl = document.getElementById('admin-history-artist-filter');
    if (!tbody) return;

    const filterUid = filterEl ? filterEl.value : 'ALL';
    const list = (filterUid && filterUid !== 'ALL')
        ? adminAllAnalytics.filter(item => item.uid === filterUid)
        : adminAllAnalytics;

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:24px; color:#888;">Belum ada laporan analitik yang tersimpan.</td></tr>`;
        return;
    }

    tbody.innerHTML = list.map(item => {
        const userObj = adminAllUsers.find(u => u.uid === item.uid);
        const artistLabel = item.artist || (userObj ? (userObj.artistStageName || userObj.name || userObj.email) : item.uid);
        const dateLabel = item.recordDate || getEntryDateObj(item).toISOString().slice(0, 10);
        const streamsVal = parseInt(item.streams || 0).toLocaleString('id-ID');
        const ugcCrVal = parseInt(item.ugcCreations || 0).toLocaleString('id-ID');
        const ugcVwVal = parseInt(item.ugcViews || 0).toLocaleString('id-ID');
        const amtVal = parseFloat(item.amount || 0).toFixed(2);

        return `
            <tr>
                <td style="font-size:12px; color:#aaa; white-space:nowrap;">${dateLabel}</td>
                <td>
                    <div style="font-weight:700; color:#fff;">${item.title || '-'}</div>
                    <div style="font-size:11px; color:#888;">${artistLabel}</div>
                </td>
                <td>
                    <span style="background:rgba(255,0,80,0.16); color:#ff759f; padding:2px 8px; border-radius:6px; font-size:11px; font-weight:700;">${item.topPlatform || 'Spotify'}</span>
                    <div style="font-size:11px; color:#999; margin-top:2px;">${item.country || 'Indonesia'}</div>
                </td>
                <td style="font-weight:600;">${streamsVal}</td>
                <td>
                    <div style="font-weight:700; color:#fff;">${ugcCrVal} UGC</div>
                    <div style="font-size:11px; color:#888;">${ugcVwVal} views</div>
                </td>
                <td style="font-weight:800; color:${parseFloat(amtVal) > 0 ? '#2ecc71' : '#fbbf24'};">$${amtVal}</td>
                <td style="white-space:nowrap;">
                    <button type="button" class="btn-admin-edit-row" onclick="openEditAnalyticsModal('${item.id}')">✏️ Edit</button>
                    <button type="button" class="btn-admin-del-row" onclick="deleteAnalyticsEntry('${item.id}')" title="Hapus Baris Ini">🗑️</button>
                </td>
            </tr>
        `;
    }).join('');
}

function openEditAnalyticsModal(docId) {
    const entry = adminAllAnalytics.find(x => x.id === docId);
    if (!entry) return alert("Data laporan tidak ditemukan.");

    document.getElementById('edit-ana-doc-id').value = entry.id;
    document.getElementById('edit-ana-uid').value = entry.uid || '';
    document.getElementById('edit-ana-old-amount').value = parseFloat(entry.amount || 0);
    document.getElementById('edit-ana-title').value = entry.title || '';
    document.getElementById('edit-ana-date').value = entry.recordDate || getEntryDateObj(entry).toISOString().slice(0, 10);
    document.getElementById('edit-ana-platform').value = entry.topPlatform || 'TikTok';
    document.getElementById('edit-ana-country').value = entry.country || 'Indonesia';
    document.getElementById('edit-ana-streams').value = parseInt(entry.streams || 0);
    document.getElementById('edit-ana-ugc-creations').value = parseInt(entry.ugcCreations || 0);
    document.getElementById('edit-ana-ugc-views').value = parseInt(entry.ugcViews || 0);
    document.getElementById('edit-ana-amount').value = parseFloat(entry.amount || 0);

    document.getElementById('admin-edit-analytics-modal').classList.remove('hidden');
}

function closeEditAnalyticsModal() {
    document.getElementById('admin-edit-analytics-modal')?.classList.add('hidden');
}

async function saveEditedAnalytics() {
    if (!isAdminUser(auth.currentUser)) return alert("Akses ditolak.");

    const docId = document.getElementById('edit-ana-doc-id').value;
    const uid = document.getElementById('edit-ana-uid').value;
    const oldAmount = parseFloat(document.getElementById('edit-ana-old-amount').value) || 0;

    const title = document.getElementById('edit-ana-title').value.trim();
    const recordDate = document.getElementById('edit-ana-date').value || getTodayDateString();
    const topPlatform = document.getElementById('edit-ana-platform').value;
    const country = document.getElementById('edit-ana-country').value;
    const streams = parseInt(document.getElementById('edit-ana-streams').value) || 0;
    const ugcCreations = parseInt(document.getElementById('edit-ana-ugc-creations').value) || 0;
    const ugcViews = parseInt(document.getElementById('edit-ana-ugc-views').value) || 0;
    const newAmount = parseFloat(document.getElementById('edit-ana-amount').value) || 0;

    if (!docId || !title) return alert("Judul lagu tidak boleh kosong.");

    try {
        await db.collection('analytics').doc(docId).update({
            title,
            recordDate,
            topPlatform,
            country,
            streams,
            ugcCreations,
            ugcViews,
            ugcLikes: Math.round(ugcViews * 0.046),
            ugcShares: Math.round(ugcCreations * 0.35),
            ugcComments: Math.round(ugcCreations * 0.53),
            ugcFavourites: Math.round(ugcCreations * 0.016),
            amount: newAmount,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        const diffAmount = newAmount - oldAmount;
        if (uid && Math.abs(diffAmount) > 0.0001) {
            const userRef = db.collection('users').doc(uid);
            const userDoc = await userRef.get();
            const currentBalance = userDoc.exists ? parseFloat(userDoc.data().balance || 0) : 0;
            const updatedBalance = Math.max(0, currentBalance + diffAmount);

            await userRef.set({
                balance: updatedBalance,
                lastUpdate: firebase.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
        }

        closeEditAnalyticsModal();
        alert(`✅ Berhasil memperbarui laporan "${title}"!\nRoyalti diubah dari $${oldAmount.toFixed(2)} menjadi $${newAmount.toFixed(2)} dan saldo artis otomatis disinkronkan.`);
    } catch (e) {
        alert("Gagal menyimpan perubahan: " + e.message);
    }
}

async function deleteAnalyticsEntry(docId) {
    if (!isAdminUser(auth.currentUser)) return alert("Akses ditolak.");
    const entry = adminAllAnalytics.find(x => x.id === docId);
    if (!entry) return;

    const amt = parseFloat(entry.amount || 0);
    if (!confirm(`Hapus laporan "${entry.title}" (${entry.recordDate || '-'})?\n${amt > 0 ? `Saldo artis juga akan dikurangi $${amt.toFixed(2)}.` : ''}`)) {
        return;
    }

    try {
        await db.collection('analytics').doc(docId).delete();
        if (entry.uid && amt > 0) {
            const userRef = db.collection('users').doc(entry.uid);
            const userDoc = await userRef.get();
            const currentBalance = userDoc.exists ? parseFloat(userDoc.data().balance || 0) : 0;
            await userRef.set({
                balance: Math.max(0, currentBalance - amt),
                lastUpdate: firebase.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
        }
        alert("Laporan analitik berhasil dihapus.");
    } catch (e) {
        alert("Gagal menghapus laporan: " + e.message);
    }
}

function onAdminAnalyticsArtistChange() {
    const anaSelect = document.getElementById('admin-analytics-artist-select');
    const uidInput = document.getElementById('admin-royalty-uid');
    const songsBox = document.getElementById('admin-analytics-songs-box');
    if (!anaSelect || !songsBox) return;

    const selectedUid = anaSelect.value;
    if (uidInput) uidInput.value = selectedUid;

    if (!selectedUid) {
        songsBox.innerHTML = `<p style="font-size: 12px; color: #777;">Pilih artis terlebih dahulu untuk memunculkan daftar lagunya...</p>`;
        return;
    }

    const artistSongs = adminAllReleases.filter(r => r.uid === selectedUid);
    if (artistSongs.length === 0) {
        songsBox.innerHTML = `<p style="font-size: 12px; color: #f59e0b;">Artis ini belum memiliki lagu yang diunggah.</p>`;
        return;
    }

    let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:6px; margin-bottom:6px; border-bottom:1px solid #26262e;">
            <span style="font-size:11px; color:#aaa; font-weight:700;">Centang lagu yang ingin diisi analitiknya (${artistSongs.length} lagu):</span>
            <button type="button" onclick="toggleAllAdminSongs()" style="background:#26262e; color:#ff759f; border:none; padding:3px 8px; border-radius:6px; font-size:10px; font-weight:700; cursor:pointer;">Pilih Semua</button>
        </div>
    `;

    artistSongs.forEach((song, idx) => {
        html += `
            <label class="admin-song-check-item">
                <input type="checkbox" class="admin-song-cb" value="${song.title}" data-genre="${song.genre || 'Pop'}" data-artist="${song.artist || ''}" ${idx === 0 ? 'checked' : ''}>
                <span style="flex:1; font-weight:600;">${song.title}</span>
                <span style="font-size:11px; color:#888;">${song.effectiveStatus || song.status}</span>
            </label>
        `;
    });

    songsBox.innerHTML = html;
}

function toggleAllAdminSongs() {
    const cbs = document.querySelectorAll('.admin-song-cb');
    const shouldCheck = Array.from(cbs).some(cb => !cb.checked);
    cbs.forEach(cb => cb.checked = shouldCheck);
}

function selectAdminArtist(uid) {
    if (adminSelectedArtistUid === uid) {
        adminSelectedArtistUid = null;
    } else {
        adminSelectedArtistUid = uid;
        const anaSelect = document.getElementById('admin-analytics-artist-select');
        const balSelect = document.getElementById('admin-balance-artist-select');
        const balUidInput = document.getElementById('admin-user-id');
        const histFilter = document.getElementById('admin-history-artist-filter');
        if (anaSelect) {
            anaSelect.value = uid;
            onAdminAnalyticsArtistChange();
        }
        if (balSelect) balSelect.value = uid;
        if (balUidInput) balUidInput.value = uid;
        if (histFilter) {
            histFilter.value = uid;
            renderAdminAnalyticsHistory();
        }
    }
    renderAdminArtistCards();
    renderAdminFilteredReleases();
    const releaseSection = document.getElementById('admin-release-list');
    if (releaseSection && adminSelectedArtistUid) {
        releaseSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

function filterAdminArtists(query) {
    adminArtistSearchQuery = (query || '').trim().toLowerCase();
    renderAdminArtistCards();
}

function renderAdminArtistCards() {
    if (!isAdminUser(auth.currentUser)) return;
    const container = document.getElementById('admin-artist-profiles-list');
    if (!container) return;

    const filteredUsers = adminAllUsers.filter(u => {
        if (!adminArtistSearchQuery) return true;
        const stageName = (u.artistStageName || u.name || '').toLowerCase();
        const email = (u.email || '').toLowerCase();
        const uid = (u.uid || '').toLowerCase();
        const artistSongs = adminAllReleases.filter(r => r.uid === u.uid).map(r => (r.title || '').toLowerCase()).join(' ');
        return stageName.includes(adminArtistSearchQuery) || email.includes(adminArtistSearchQuery) || uid.includes(adminArtistSearchQuery) || artistSongs.includes(adminArtistSearchQuery);
    });

    let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
            <div>
                <h3 style="color: var(--primary); margin-bottom: 4px;">Database Profil &amp; Rilis Artis (${adminAllUsers.length} Akun)</h3>
                <p style="font-size: 12px; color: var(--text-muted);">Klik kartu nama artis di bawah untuk langsung menampilkan urutan lagu rilisan khusus artis tersebut.</p>
            </div>
            <input type="text" value="${adminArtistSearchQuery}" oninput="filterAdminArtists(this.value)" placeholder="🔍 Cari nama artis, judul lagu, atau UID..." style="max-width: 280px; margin-bottom: 0;">
        </div>
    `;

    if (filteredUsers.length === 0) {
        html += `<p style="color:#999;">Tidak ada akun artis yang cocok.</p>`;
        container.innerHTML = html;
        return;
    }

    html += `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 14px;">`;
    filteredUsers.forEach(u => {
        const uid = u.uid;
        const stageName = u.artistStageName || u.name || '-';
        const avatar = u.customAvatarUrl || u.photoURL || 'https://via.placeholder.com/80';
        const artistReleases = adminAllReleases.filter(r => r.uid === uid);
        const isSelected = adminSelectedArtistUid === uid;

        const legalStatus = (u.legalName && u.idNumber)
            ? `<span style="background:#14532d; color:#4ade80; padding:2px 8px; border-radius:6px; font-size:10px; font-weight:700;">Legal Lengkap</span>`
            : `<span style="background:#3f3f46; color:#d4d4d8; padding:2px 8px; border-radius:6px; font-size:10px;">Belum Lengkap</span>`;

        html += `
            <div onclick="selectAdminArtist('${uid}')" class="admin-artist-card ${isSelected ? 'selected-artist' : ''}">
                <div style="display:flex; align-items:center; gap:12px; margin-bottom:12px;">
                    <img src="${avatar}" style="width:52px; height:52px; border-radius:50%; object-fit:cover; border:1px solid #444; flex-shrink:0;">
                    <div style="min-width:0; flex:1;">
                        <div style="font-weight:800; color:#fff; font-size:15px;">${stageName}</div>
                        <div style="font-size:11px; color:#a0a0a0; overflow:hidden; text-overflow:ellipsis;">${u.email || '-'}</div>
                        <div style="margin-top:5px; display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                            ${legalStatus}
                            <span style="background:rgba(255,0,80,0.16); color:#ff759f; padding:2px 8px; border-radius:6px; font-size:10px; font-weight:800;">🎵 ${artistReleases.length} Rilis</span>
                        </div>
                    </div>
                </div>

                <div style="font-size:12px; color:#d4d4d8; line-height:1.65; border-top:1px solid #262626; padding-top:10px;">
                    <div><strong>Telepon:</strong> ${u.phone || '-'} | <strong>Wilayah:</strong> ${u.region || '-'}</div>
                    <div><strong>Nama Resmi:</strong> ${u.legalName || '-'}</div>
                    <div><strong>Identitas:</strong> ${u.idType || 'KTP'} — <span style="color:#ff759f; font-weight:700;">${u.idNumber || '-'}</span></div>
                    <div><strong>Saldo:</strong> <span style="color:#2ecc71; font-weight:700;">$${parseFloat(u.balance || 0).toFixed(2)}</span></div>
                </div>

                <div style="margin-top:10px; padding-top:8px; border-top:1px solid #262626; display:flex; justify-content:space-between; align-items:center; gap:6px;">
                    <span style="font-size:10px; color:#777; font-family:monospace; overflow:hidden; text-overflow:ellipsis;">${uid}</span>
                    <button type="button" onclick="event.stopPropagation(); navigator.clipboard.writeText('${uid}'); alert('UID Artis dicopy!')" style="background:#262626; color:#fff; border:none; padding:4px 10px; border-radius:6px; font-size:10px; cursor:pointer; flex-shrink:0;">Copy UID</button>
                </div>
            </div>
        `;
    });
    html += `</div>`;
    container.innerHTML = html;
}

function renderAdminFilteredReleases() {
    const adminList = document.getElementById('admin-release-list');
    if (!adminList) return;

    let releasesToShow = adminAllReleases;
    let headerTitle = `Semua Rilis Masuk (${adminAllReleases.length} Lagu)`;
    let resetBtnHtml = "";

    if (adminSelectedArtistUid) {
        const artistObj = adminAllUsers.find(u => u.uid === adminSelectedArtistUid);
        const artistName = artistObj ? (artistObj.artistStageName || artistObj.name || artistObj.email) : adminSelectedArtistUid;
        releasesToShow = adminAllReleases.filter(r => r.uid === adminSelectedArtistUid);
        headerTitle = `Urutan Rilis Khusus: ${artistName} (${releasesToShow.length} Lagu)`;
        resetBtnHtml = `<button type="button" onclick="selectAdminArtist('${adminSelectedArtistUid}')" style="background:#26262e; color:#fff; border:1px solid #3f3f46; padding:6px 14px; border-radius:50px; font-size:12px; font-weight:700; cursor:pointer;">Tampilkan Semua Rilis</button>`;
    }

    let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin: 22px 0 15px;">
            <h3 style="color:#fff;">${headerTitle}</h3>
            ${resetBtnHtml}
        </div>
    `;

    if (releasesToShow.length === 0) {
        html += `<div class="dash-card"><p style="color:#999;">Belum ada lagu yang dirilis oleh artis ini.</p></div>`;
        adminList.innerHTML = html;
        return;
    }

    releasesToShow.forEach((d, idx) => {
        const linkAudio = d.audioLink || d.driveLink || "#";
        const linkArtwork = d.artworkLink || "https://via.placeholder.com/150?text=No+Artwork";
        const safeLyrics = d.lyrics ? d.lyrics.replace(/</g, "&lt;").replace(/>/g, "&gt;") : "";
        const effStatus = d.effectiveStatus || d.status || 'Review';
        const stLower = effStatus.toLowerCase();

        let statusBadge = `<span style="background:#3f3f46; color:#fbbf24; padding:3px 10px; border-radius:99px; font-size:11px; font-weight:800;">● ${effStatus}</span>`;
        if (stLower === 'live') {
            statusBadge = `<span style="background:rgba(34,197,94,0.18); border:1px solid #22c55e; color:#4ade80; padding:3px 10px; border-radius:99px; font-size:11px; font-weight:800;">● LIVE</span>`;
        } else if (stLower === 'approve') {
            statusBadge = `<span style="background:rgba(34,197,94,0.18); border:1px solid #22c55e; color:#4ade80; padding:3px 10px; border-radius:99px; font-size:11px; font-weight:800;">✓ APPROVED (Auto-Live ${d.releaseDate || '-'})</span>`;
        } else if (stLower === 'decline') {
            statusBadge = `<span style="background:rgba(239,68,68,0.18); border:1px solid #ef4444; color:#f87171; padding:3px 10px; border-radius:99px; font-size:11px; font-weight:800;">✕ DECLINED</span>`;
        }

        html += `
            <div class="dash-card" style="padding:20px; margin-bottom:16px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
                    <div>
                        <span style="color:var(--primary); font-weight:800; margin-right:6px;">#${idx + 1}</span>
                        <strong style="font-size:1.05rem; color:#fff;">${d.title}</strong> — <span style="color:#d4d4d8;">${d.artist}</span>
                    </div>
                    ${statusBadge}
                </div>
                
                <p style="font-size:12px; color:#a0a0ab; margin: 6px 0;">
                    🌐 Bahasa Judul: <strong style="color:#fff;">${d.titleLanguage || '-'}</strong> | 🗣️ Bahasa Lirik: <strong style="color:#fff;">${d.lyricsLanguage || '-'}</strong> | 🔞 Explicit: <strong style="color:#fff;">${d.explicitContent || 'No'}</strong>
                </p>

                <p style="font-size:12px; color:#a0a0ab; margin: 6px 0;">
                    🎤 Role: <span style="color:#ff759f;">${d.performerRole || 'Vocals'}</span> | ✍️ Penulis: <span style="color:#ff759f;">${d.writer || '-'}</span> | 🎛️ Produser: <span style="color:#ff759f;">${d.producer || '-'}</span>
                </p>

                <p style="font-size:12px; color:#a0a0ab; margin: 6px 0;">
                    🤖 AI Cover: <strong style="color:${d.aiCover ? '#ff759f' : '#4ade80'};">${d.aiCover ? 'YES' : 'NO'}</strong> | 🤖 AI Audio: <strong style="color:${d.aiAudio ? '#ff759f' : '#4ade80'};">${d.aiAudio ? 'YES' : 'NO'}</strong> | 📅 Jadwal Rilis: <strong style="color:#fff;">${d.releaseDate || '-'}</strong>
                </p>
                
                ${safeLyrics ? `
                <details style="margin: 8px 0; font-size: 12px;">
                    <summary style="cursor:pointer; font-weight:700; color:#ff759f;">📜 Lihat Lirik Lagu</summary>
                    <pre style="white-space:pre-wrap; background:#1a1a20; color:#eaeaea; padding:10px; border-radius:8px; margin-top:6px; font-family:inherit;">${safeLyrics}</pre>
                </details>` : ''}

                <div style="margin: 14px 0; background: #18181d; padding: 14px; border-radius: 12px; border: 1px solid #282830; display:flex; align-items:center; gap:16px; flex-wrap:wrap;">
                    <a href="${linkArtwork}" target="_blank" title="Klik untuk memperbesar cover">
                        <img src="${linkArtwork}" style="width: 84px; height: 84px; object-fit: cover; border-radius: 10px; border: 1px solid #333; display: block;" alt="Artwork Admin">
                    </a>
                    <div style="flex:1; min-width:210px;">
                        <p style="font-size:11px; margin: 0 0 6px; color: #a0a0ab; font-weight: 700;">🎵 Audio Master:</p>
                        <audio controls style="width: 100%; height: 34px; display: block;">
                            <source src="${linkAudio}" type="audio/mpeg">
                        </audio>
                    </div>
                </div>
                
                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap:8px;">
                    <button style="background:#22c55e; color:white; border:none; padding:10px; border-radius:8px; cursor:pointer; font-size:11px; font-weight:800;" onclick="updateStatus('${d.id}', 'Approve')">✓ APPROVE (AUTO-LIVE)</button>
                    <button style="background:#2563eb; color:white; border:none; padding:10px; border-radius:8px; cursor:pointer; font-size:11px; font-weight:800;" onclick="updateStatus('${d.id}', 'Live')">SET LIVE SEKARANG</button>
                    <button style="background:#ef4444; color:white; border:none; padding:10px; border-radius:8px; cursor:pointer; font-size:11px; font-weight:800;" onclick="updateStatus('${d.id}', 'Decline')">DECLINE</button>
                    <button style="background:#27272a; color:white; border:none; padding:10px; border-radius:8px; cursor:pointer; font-size:11px; font-weight:800;" onclick="updateStatus('${d.id}', 'Take Down')">TAKE DOWN</button>
                </div>
            </div>`;
    });

    adminList.innerHTML = html;
}

async function updateBalance() {
    if (!isAdminUser(auth.currentUser)) return alert("Akses ditolak.");
    const uid = document.getElementById('admin-user-id').value.trim();
    const amountStr = document.getElementById('admin-amount').value;
    const amount = parseFloat(amountStr);

    if (!uid || isNaN(amount)) return alert("Mohon masukkan data UID dan Nominal valid!");

    try {
        await db.collection('users').doc(uid).set({ 
            balance: amount,
            lastUpdate: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        
        alert(`Berhasil! Saldo untuk UID ${uid} sekarang: $${amount}`);
        document.getElementById('admin-amount').value = "";
    } catch (error) {
        alert("Gagal update saldo: " + error.message);
    }
}

async function updateStatus(id, newStatus) {
    if (!isAdminUser(auth.currentUser)) return alert("Akses ditolak.");
    if(confirm(`Ubah status rilis menjadi ${newStatus}?`)) {
        try {
            await db.collection('releases').doc(id).update({ 
                status: newStatus,
                isNewStatus: true 
            });
            alert(`Status berhasil diperbarui menjadi ${newStatus}!`);
        } catch (e) {
            alert("Gagal memperbarui status.");
        }
    }
}

// ==========================================
// LOGIKA INPUT ANALITIK & ROYALTI BARU (MULTI-LAGU + NEGARA + PLATFORM)
// ==========================================
async function submitRoyaltyAndAnalytics() {
    if (!isAdminUser(auth.currentUser)) return alert("Akses ditolak.");

    const uid = document.getElementById('admin-royalty-uid').value.trim();
    const selectedSongNodes = Array.from(document.querySelectorAll('.admin-song-cb:checked'));
    const platform = document.getElementById('admin-royalty-platform').value;
    const country = document.getElementById('admin-royalty-country').value;
    const streams = parseInt(document.getElementById('admin-royalty-streams').value) || 0;
    const ugcCreations = parseInt(document.getElementById('admin-royalty-ugc-creations').value) || 0;
    const ugcViews = parseInt(document.getElementById('admin-royalty-ugc-views').value) || 0;
    const amount = parseFloat(document.getElementById('admin-royalty-amount').value) || 0;

    if (!uid) {
        return alert("⚠️ Pilih nama artis terlebih dahulu!");
    }
    if (selectedSongNodes.length === 0) {
        return alert("⚠️ Centang minimal 1 lagu rilisan artis yang ingin diisi analitiknya!");
    }
    if (streams === 0 && ugcCreations === 0 && ugcViews === 0 && amount === 0) {
        return alert("⚠️ Masukkan minimal salah satu angka (Streams, UGC Creations, UGC Views, atau Royalti)!");
    }

    try {
        const batch = db.batch();
        const todayStr = getTodayDateString();
        let totalRoyaltyAdded = 0;

        selectedSongNodes.forEach(cb => {
            const title = cb.value;
            const genre = cb.dataset.genre || 'Pop';
            const artistName = cb.dataset.artist || '';
            const docRef = db.collection('analytics').doc();

            batch.set(docRef, {
                uid,
                artist: artistName,
                title,
                genre,
                topPlatform: platform,
                country,
                streams,
                ugcCreations,
                ugcViews,
                ugcLikes: Math.round(ugcViews * 0.046),
                ugcShares: Math.round(ugcCreations * 0.35),
                ugcComments: Math.round(ugcCreations * 0.53),
                ugcFavourites: Math.round(ugcCreations * 0.016),
                amount,
                recordDate: todayStr,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });

            totalRoyaltyAdded += amount;
        });

        await batch.commit();

        if (totalRoyaltyAdded > 0) {
            const userRef = db.collection('users').doc(uid);
            const userDoc = await userRef.get();
            const currentBalance = userDoc.exists ? parseFloat(userDoc.data().balance || 0) : 0;

            await userRef.set({
                balance: currentBalance + totalRoyaltyAdded,
                lastUpdate: firebase.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
        }

        alert(`✅ Berhasil menambahkan analitik untuk ${selectedSongNodes.length} lagu sekaligus!`);

        document.getElementById('admin-royalty-streams').value = "0";
        document.getElementById('admin-royalty-ugc-creations').value = "0";
        document.getElementById('admin-royalty-ugc-views').value = "0";
        document.getElementById('admin-royalty-amount').value = "0";
    } catch (e) {
        alert("Gagal memproses analitik: " + e.message);
    }
}

// ==========================================
// LOGIKA ANALITIK USER: AKUMULASI TIME-SERIES (7D, 14D, 30D, 90D, 1Y)
// ==========================================
let allUserAnalyticsEntries = [];
let dailyChartInstance = null;
let ugcChartInstance = null;
let currentUgcChartMetric = 'creations';

function switchAnalyticsTab(tabName) {
    ['daily', 'revenue', 'ugc'].forEach(t => {
        document.getElementById(`analytics-view-${t}`)?.classList.add('hidden');
        document.getElementById(`tab-btn-${t}`)?.classList.remove('active');
    });
    document.getElementById(`analytics-view-${tabName}`)?.classList.remove('hidden');
    document.getElementById(`tab-btn-${tabName}`)?.classList.add('active');
    refreshAnalyticsViews();
}

function setUgcChartMetric(metric) {
    currentUgcChartMetric = metric;
    ['creations', 'views', 'engagement'].forEach(m => {
        const btn = document.getElementById(`ugc-metric-${m}`);
        if (btn) {
            btn.classList.toggle('active', m === metric);
            const label = m === 'creations' ? 'Creations' : (m === 'views' ? 'Views' : 'Engagement*');
            btn.innerText = m === metric ? `✓ ${label}` : label;
        }
    });
    refreshAnalyticsViews();
}

function formatCompactNumber(num) {
    const n = Number(num) || 0;
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return n.toLocaleString('id-ID');
}

function getEntryDateObj(entry) {
    if (entry.recordDate) {
        return new Date(entry.recordDate + 'T12:00:00');
    }
    if (entry.timestamp && typeof entry.timestamp.toDate === 'function') {
        return entry.timestamp.toDate();
    }
    return new Date();
}

function filterEntriesByDays(entries, days) {
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (days - 1));
    return entries.filter(e => getEntryDateObj(e) >= cutoff);
}

function loadUserAnalytics(uid) {
    db.collection('analytics').where('uid', '==', uid).onSnapshot(snap => {
        let items = [];
        snap.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
        items.sort((a, b) => getEntryDateObj(b) - getEntryDateObj(a));
        allUserAnalyticsEntries = items;
        refreshAnalyticsViews();
    });
}

function refreshAnalyticsViews() {
    renderDailyTrendsView();
    renderRevenueOverviewView();
    renderUgcTrendsView();
}

function renderDailyTrendsView() {
    const daysEl = document.getElementById('daily-days-filter');
    const days = daysEl ? parseInt(daysEl.value) || 7 : 7;
    const filtered = filterEntriesByDays(allUserAnalyticsEntries, days);

    const lastUpdatedEl = document.getElementById('daily-last-updated');
    if (lastUpdatedEl) {
        lastUpdatedEl.innerText = allUserAnalyticsEntries.length > 0
            ? getEntryDateObj(allUserAnalyticsEntries[0]).toISOString().slice(0, 10)
            : getTodayDateString();
    }

    let totalStreams = 0;
    const channelTotals = {};
    const trackTotals = {};
    const countryTotals = {};

    filtered.forEach(d => {
        const s = parseInt(d.streams || 0);
        const ch = d.topPlatform || 'Spotify';
        const tr = d.title || 'Unknown Track';
        const ar = d.artist || '';
        const cn = d.country || 'Indonesia';

        totalStreams += s;
        channelTotals[ch] = (channelTotals[ch] || 0) + s;
        if (!trackTotals[tr]) trackTotals[tr] = { streams: 0, artist: ar };
        trackTotals[tr].streams += s;
        countryTotals[cn] = (countryTotals[cn] || 0) + s;
    });

    const totalEl = document.getElementById('total-streams-display');
    if (totalEl) totalEl.innerText = totalStreams.toLocaleString('id-ID');

    const chListEl = document.getElementById('channel-ranking-list');
    if (chListEl) {
        const sortedCh = Object.entries(channelTotals).sort((a, b) => b[1] - a[1]);
        if (sortedCh.length === 0) {
            chListEl.innerHTML = `<p style="color:#777; font-size:13px;">Belum ada data streams pada periode ${days} hari ini.</p>`;
        } else {
            chListEl.innerHTML = sortedCh.map(([name, val], i) => `
                <div class="ranking-row-item">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <span class="ranking-num">${i + 1}</span>
                        <strong style="font-size:13px; color:#fff;">${name}</strong>
                    </div>
                    <strong style="font-size:13px; color:#ff759f;">${val.toLocaleString('id-ID')}</strong>
                </div>
            `).join('');
        }
    }

    const fanEl = document.getElementById('fan-favorite-list');
    if (fanEl) {
        const sortedTracks = Object.entries(trackTotals).sort((a, b) => b[1].streams - a[1].streams).slice(0, 5);
        fanEl.innerHTML = sortedTracks.length === 0
            ? `<p style="color:#777; font-size:13px;">Belum ada data lagu.</p>`
            : sortedTracks.map(([title, info], i) => `
                <div class="ranking-row-item">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <span class="ranking-num">${i + 1}</span>
                        <div>
                            <div style="font-weight:700; font-size:13px; color:#fff;">${title}</div>
                            <div style="font-size:11px; color:#888;">${info.artist}</div>
                        </div>
                    </div>
                    <strong style="font-size:13px; color:#fff;">${info.streams.toLocaleString('id-ID')}</strong>
                </div>
            `).join('');
    }

    const globalEl = document.getElementById('global-reach-list');
    if (globalEl) {
        const sortedCountries = Object.entries(countryTotals).sort((a, b) => b[1] - a[1]).slice(0, 5);
        globalEl.innerHTML = sortedCountries.length === 0
            ? `<p style="color:#777; font-size:13px;">Belum ada data negara.</p>`
            : sortedCountries.map(([country, val], i) => `
                <div class="ranking-row-item">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <span class="ranking-num">${i + 1}</span>
                        <strong style="font-size:13px; color:#fff;">${country}</strong>
                    </div>
                    <strong style="font-size:13px; color:#fff;">${val.toLocaleString('id-ID')}</strong>
                </div>
            `).join('');
    }

    const bucketCount = Math.min(days, 14);
    const stepDays = Math.max(1, Math.ceil(days / bucketCount));
    const labels = [];
    const dataSeries = [];

    for (let i = bucketCount - 1; i >= 0; i--) {
        const endD = new Date();
        endD.setHours(23, 59, 59, 999);
        endD.setDate(endD.getDate() - (i * stepDays));

        const startD = new Date(endD);
        startD.setHours(0, 0, 0, 0);
        startD.setDate(startD.getDate() - (stepDays - 1));

        labels.push(`${String(endD.getMonth() + 1).padStart(2, '0')}-${String(endD.getDate()).padStart(2, '0')}`);

        const sumBucket = filtered.reduce((acc, item) => {
            const dt = getEntryDateObj(item);
            return (dt >= startD && dt <= endD) ? acc + parseInt(item.streams || 0) : acc;
        }, 0);
        dataSeries.push(sumBucket);
    }

    const ctx = document.getElementById('analyticsChart');
    if (ctx) {
        if (dailyChartInstance) dailyChartInstance.destroy();
        dailyChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    label: 'Music Streams',
                    data: dataSeries,
                    borderColor: '#ff0050',
                    backgroundColor: 'rgba(255, 0, 80, 0.16)',
                    borderWidth: 3,
                    pointRadius: 3,
                    tension: 0.35,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, ticks: { color: '#888' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                    x: { ticks: { color: '#888', maxRotation: 0 }, grid: { display: false } }
                }
            }
        });
    }
}

function renderRevenueOverviewView() {
    const daysEl = document.getElementById('revenue-days-filter');
    const days = daysEl ? parseInt(daysEl.value) || 30 : 30;
    const filtered = filterEntriesByDays(allUserAnalyticsEntries, days);

    const royaltyTable = document.getElementById('royalty-table-body');
    const totalRevEl = document.getElementById('total-revenue-period-display');
    let totalRev = 0;

    if (royaltyTable) {
        royaltyTable.innerHTML = "";
        if (filtered.length === 0) {
            royaltyTable.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:26px; color:#888;">Belum ada laporan pendapatan pada periode ${days} hari terakhir.</td></tr>`;
        } else {
            filtered.forEach(d => {
                const amt = parseFloat(d.amount || 0);
                totalRev += amt;
                const dateLabel = getEntryDateObj(d).toLocaleDateString('id-ID');
                const metricText = d.ugcCreations > 0
                    ? `${parseInt(d.ugcCreations).toLocaleString('id-ID')} UGC`
                    : `${parseInt(d.streams || 0).toLocaleString('id-ID')} Streams`;

                royaltyTable.innerHTML += `
                    <tr>
                        <td style="font-size:12px; color:#aaa;">${dateLabel}</td>
                        <td style="font-weight:700; color:#fff;">${d.title}</td>
                        <td><span style="background:rgba(255,0,80,0.15); color:#ff759f; padding:3px 8px; border-radius:8px; font-size:11px; font-weight:700;">${d.topPlatform || 'Spotify'}</span> <span style="font-size:11px; color:#888;">(${d.country || 'Indonesia'})</span></td>
                        <td style="font-weight:600;">${metricText}</td>
                        <td style="font-weight:800; color:#2ecc71;">+$${amt.toFixed(2)}</td>
                    </tr>`;
            });
        }
    }

    if (totalRevEl) totalRevEl.innerText = `$${totalRev.toFixed(2)}`;
}

function renderUgcTrendsView() {
    const daysEl = document.getElementById('ugc-days-filter');
    const channelEl = document.getElementById('ugc-channel-filter');
    const days = daysEl ? parseInt(daysEl.value) || 7 : 7;
    const channelFilter = channelEl ? channelEl.value : 'ALL';

    let filtered = filterEntriesByDays(allUserAnalyticsEntries, days);
    if (channelFilter !== 'ALL') {
        filtered = filtered.filter(d => (d.topPlatform || '').toLowerCase() === channelFilter.toLowerCase());
    }

    let totalCreations = 0;
    let totalViews = 0;
    let totalLikes = 0;
    let totalShares = 0;
    let totalComments = 0;
    let totalFavourites = 0;

    const trackMap = {};
    const artistMap = {};
    const territoryMap = {};
    const genreMap = {};

    filtered.forEach(d => {
        const cr = parseInt(d.ugcCreations || 0);
        const vw = parseInt(d.ugcViews || 0);
        const lk = parseInt(d.ugcLikes || Math.round(vw * 0.046));
        const sh = parseInt(d.ugcShares || Math.round(cr * 0.35));
        const cm = parseInt(d.ugcComments || Math.round(cr * 0.53));
        const fv = parseInt(d.ugcFavourites || Math.round(cr * 0.016));

        totalCreations += cr;
        totalViews += vw;
        totalLikes += lk;
        totalShares += sh;
        totalComments += cm;
        totalFavourites += fv;

        const title = d.title || 'Unknown Track';
        const artist = d.artist || 'Artis VanTone';
        const territory = d.country || 'Indonesia';
        const genre = d.genre || 'Pop';

        if (!trackMap[title]) trackMap[title] = { artist, creations: 0, views: 0, likes: 0, shares: 0, comments: 0 };
        trackMap[title].creations += cr;
        trackMap[title].views += vw;
        trackMap[title].likes += lk;
        trackMap[title].shares += sh;
        trackMap[title].comments += cm;

        artistMap[artist] = (artistMap[artist] || 0) + cr;
        territoryMap[territory] = (territoryMap[territory] || 0) + cr;
        genreMap[genre] = (genreMap[genre] || 0) + cr;
    });

    const sortedTracks = Object.entries(trackMap).sort((a, b) => b[1].creations - a[1].creations);
    const sortedArtists = Object.entries(artistMap).sort((a, b) => b[1] - a[1]);
    const sortedTerritories = Object.entries(territoryMap).sort((a, b) => b[1] - a[1]);
    const sortedGenres = Object.entries(genreMap).sort((a, b) => b[1] - a[1]);

    document.getElementById('ugc-top-track').innerText = sortedTracks[0] ? sortedTracks[0][0] : '-';
    document.getElementById('ugc-top-track-artist').innerText = sortedTracks[0] ? sortedTracks[0][1].artist : '-';
    document.getElementById('ugc-total-creations').innerText = formatCompactNumber(totalCreations);
    document.getElementById('ugc-total-views').innerText = formatCompactNumber(totalViews);
    document.getElementById('ugc-top-artist').innerText = sortedArtists[0] ? sortedArtists[0][0] : '-';
    document.getElementById('ugc-top-artist-count').innerText = `${formatCompactNumber(sortedArtists[0] ? sortedArtists[0][1] : 0)} Creations`;
    document.getElementById('ugc-top-territory').innerText = sortedTerritories[0] ? sortedTerritories[0][0] : '-';
    document.getElementById('ugc-top-territory-count').innerText = `${formatCompactNumber(sortedTerritories[0] ? sortedTerritories[0][1] : 0)} Creations`;

    document.getElementById('core-ugc-creations').innerText = formatCompactNumber(totalCreations);
    document.getElementById('core-ugc-views').innerText = formatCompactNumber(totalViews);
    document.getElementById('core-ugc-likes').innerText = formatCompactNumber(totalLikes);
    document.getElementById('core-ugc-shares').innerText = formatCompactNumber(totalShares);
    document.getElementById('core-ugc-comments').innerText = formatCompactNumber(totalComments);
    document.getElementById('core-ugc-favourites').innerText = formatCompactNumber(totalFavourites);

    const terrEl = document.getElementById('ugc-territories-ranking');
    if (terrEl) {
        terrEl.innerHTML = sortedTerritories.length === 0
            ? `<p style="color:#777; font-size:13px;">Belum ada data wilayah.</p>`
            : sortedTerritories.slice(0, 5).map(([name, val], i) => {
                const pct = totalCreations > 0 ? ((val / totalCreations) * 100).toFixed(2) : '0.00';
                return `
                    <div class="ranking-row-item">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <span class="ranking-num">${i + 1}</span>
                            <strong style="font-size:13px; color:#fff;">${name}</strong>
                        </div>
                        <div style="text-align:right;">
                            <div style="font-weight:800; font-size:13px; color:#fff;">${val.toLocaleString('id-ID')}</div>
                            <div style="font-size:10px; color:#888;">${pct}%</div>
                        </div>
                    </div>
                `;
            }).join('');
    }

    const genreEl = document.getElementById('ugc-genres-ranking');
    if (genreEl) {
        genreEl.innerHTML = sortedGenres.length === 0
            ? `<p style="color:#777; font-size:13px;">Belum ada data genre.</p>`
            : sortedGenres.slice(0, 5).map(([name, val], i) => {
                const pct = totalCreations > 0 ? ((val / totalCreations) * 100).toFixed(2) : '0.00';
                return `
                    <div class="ranking-row-item">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <span class="ranking-num">${i + 1}</span>
                            <strong style="font-size:13px; color:#fff;">${name}</strong>
                        </div>
                        <div style="text-align:right;">
                            <div style="font-weight:800; font-size:13px; color:#fff;">${val.toLocaleString('id-ID')}</div>
                            <div style="font-size:10px; color:#888;">${pct}%</div>
                        </div>
                    </div>
                `;
            }).join('');
    }

    const topPerfEl = document.getElementById('ugc-top-performing-list');
    if (topPerfEl) {
        topPerfEl.innerHTML = sortedTracks.length === 0
            ? `<p style="color:#777; font-size:13px;">Belum ada data performa UGC.</p>`
            : sortedTracks.slice(0, 5).map(([title, info]) => `
                <div style="background:#191920; border:1px solid #282832; border-radius:14px; padding:14px; margin-bottom:10px;">
                    <div style="font-weight:800; font-size:14px; color:#fff;">${title}</div>
                    <div style="font-size:12px; color:#888; margin-bottom:10px;">${info.artist}</div>
                    <div class="core-metrics-strip" style="margin-top:0;">
                        <div class="core-metric-cell"><span>Creations</span><strong>${formatCompactNumber(info.creations)}</strong></div>
                        <div class="core-metric-cell"><span>Views</span><strong>${formatCompactNumber(info.views)}</strong></div>
                        <div class="core-metric-cell"><span>Likes*</span><strong>${formatCompactNumber(info.likes)}</strong></div>
                        <div class="core-metric-cell"><span>Shares*</span><strong>${formatCompactNumber(info.shares)}</strong></div>
                        <div class="core-metric-cell"><span>Comments*</span><strong>${formatCompactNumber(info.comments)}</strong></div>
                    </div>
                </div>
            `).join('');
    }

    const bucketCount = Math.min(days, 14);
    const stepDays = Math.max(1, Math.ceil(days / bucketCount));
    const labels = [];
    const tiktokSeries = [];
    const fbSeries = [];
    const igSeries = [];

    const extractMetricVal = (item) => {
        if (currentUgcChartMetric === 'views') return parseInt(item.ugcViews || 0);
        if (currentUgcChartMetric === 'engagement') {
            return parseInt(item.ugcLikes || 0) + parseInt(item.ugcShares || 0) + parseInt(item.ugcComments || 0);
        }
        return parseInt(item.ugcCreations || 0);
    };

    for (let i = bucketCount - 1; i >= 0; i--) {
        const endD = new Date();
        endD.setHours(23, 59, 59, 999);
        endD.setDate(endD.getDate() - (i * stepDays));

        const startD = new Date(endD);
        startD.setHours(0, 0, 0, 0);
        startD.setDate(startD.getDate() - (stepDays - 1));

        labels.push(`${String(endD.getDate()).padStart(2, '0')}-${String(endD.getMonth() + 1).padStart(2, '0')}`);

        let tt = 0, fb = 0, ig = 0;
        filtered.forEach(item => {
            const dt = getEntryDateObj(item);
            if (dt >= startD && dt <= endD) {
                const val = extractMetricVal(item);
                const plat = (item.topPlatform || 'TikTok').toLowerCase();
                if (plat.includes('facebook')) fb += val;
                else if (plat.includes('instagram')) ig += val;
                else tt += val;
            }
        });
        tiktokSeries.push(tt);
        fbSeries.push(fb);
        igSeries.push(ig);
    }

    const ugcCtx = document.getElementById('ugcTrendsChart');
    if (ugcCtx) {
        if (ugcChartInstance) ugcChartInstance.destroy();
        ugcChartInstance = new Chart(ugcCtx, {
            type: 'line',
            data: {
                labels,
                datasets: [
                    { label: 'TikTok', data: tiktokSeries, borderColor: '#ffffff', backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 2.5, tension: 0.4 },
                    { label: 'Facebook', data: fbSeries, borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.08)', borderWidth: 2.5, tension: 0.4 },
                    { label: 'Instagram', data: igSeries, borderColor: '#ff0050', backgroundColor: 'rgba(255,0,80,0.08)', borderWidth: 2.5, tension: 0.4 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#ccc', font: { size: 11 } } } },
                scales: {
                    y: { beginAtZero: true, ticks: { color: '#888' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                    x: { ticks: { color: '#888', maxRotation: 0 }, grid: { display: false } }
                }
            }
        });
    }
}

// ==========================================
// HANDLER DROPDOWN & PREVIEW UPLOAD
// ==========================================
window.onclick = function(event) {
    const dropdown = document.getElementById('profile-dropdown');
    if (dropdown && dropdown.classList.contains('active')) {
        if (!event.target.closest('.profile-trigger')) dropdown.classList.remove('active');
    }
};

document.querySelectorAll('.faq-question').forEach(btn => {
    btn.addEventListener('click', () => btn.parentElement.classList.toggle('active'));
});

document.getElementById('audio-file')?.addEventListener('change', function(event) {
    const file = event.target.files[0];
    const previewContainer = document.getElementById('audio-preview-container');
    const player = document.getElementById('audio-preview-player');
    if (file && previewContainer && player) {
        player.src = URL.createObjectURL(file);
        previewContainer.classList.remove('hidden');
    }
});

document.getElementById('artwork-file')?.addEventListener('change', async function(event) {
    const file = event.target.files[0];
    const previewContainer = document.getElementById('artwork-preview-container');
    const previewImg = document.getElementById('artwork-preview-img');
    const errorDimen = document.getElementById('error-artwork-dimen');

    if (file) {
        if(errorDimen) errorDimen.classList.add('hidden');
        const isImageValid = await validateImageResolution(file);
        
        if (!isImageValid) {
            if(errorDimen) errorDimen.classList.remove('hidden');
            if(previewContainer) previewContainer.classList.add('hidden');
            event.target.value = ""; 
            alert("Gagal: Ukuran artwork Anda tidak memenuhi standar minimal 3000x3000px.");
            return;
        }
        if(previewImg && previewContainer) {
            previewImg.src = URL.createObjectURL(file);
            previewContainer.classList.remove('hidden');
        }
    }
});

// ==========================================
// VALIDASI KALENDER & DSP SELECTION
// ==========================================
function batasiTanggalRilis() {
    const dateInput = document.getElementById('release-date');
    if (!dateInput) return;

    const hariIni = new Date();
    hariIni.setDate(hariIni.getDate() + 7); 

    const tglMinimal = `${hariIni.getFullYear()}-${String(hariIni.getMonth() + 1).padStart(2, '0')}-${String(hariIni.getDate()).padStart(2, '0')}`;
    dateInput.min = tglMinimal;
    dateInput.value = tglMinimal;
}

function hitungPilihan() {
    const checkedCount = document.querySelectorAll('.store-cb:checked').length;
    const displayCount = document.getElementById('selected-count');
    if (displayCount) displayCount.innerText = checkedCount;
}

function toggleAllStores(forceState = null) {
    const checkboxes = document.querySelectorAll('.store-cb');
    const checkTarget = (forceState !== null) ? forceState : document.querySelectorAll('.store-cb:checked').length < checkboxes.length;

    checkboxes.forEach(cb => { cb.checked = checkTarget; });
    hitungPilihan();
}

batasiTanggalRilis();

// ==========================================
// FUNGSI AKSI ARTIS: LIHAT METADATA & HAPUS
// ==========================================
function lihatMetadataArtis(id) {
    db.collection('releases').doc(id).get().then(doc => {
        if (!doc.exists) return alert("Data tidak ditemukan.");
        const d = doc.data();
        const daftarToko = d.stores ? d.stores.join(', ') : '-';
        
        alert(
            `📊 DETAIL METADATA RILIS VANTONE\n\n` +
            `• Judul Lagu : ${d.title} (${d.titleLanguage || '-'})\n` +
            `• Nama Artis : ${d.artist} [${d.performerRole || 'Vocals'}]\n` +
            `• Penulis Lagu: ${d.writer || '-'}\n` +
            `• Produser Musik: ${d.producer || '-'}\n` +
            `• Genre Musik: ${d.genre || '-'}\n` +
            `• Bahasa Lirik: ${d.lyricsLanguage || '-'} (Explicit: ${d.explicitContent || 'No'})\n` +
            `• AI Tag: Cover=${d.aiCover ? 'Yes' : 'No'}, Audio=${d.aiAudio ? 'Yes' : 'No'}\n` +
            `• Tanggal Rilis: ${d.releaseDate || '-'}\n` +
            `• Didistribusikan Ke: ${daftarToko}\n\n` +
            `Status Lagu Anda saat ini aktif dan terverifikasi di seluruh platform dunia.`
        );
    }).catch(err => alert("Gagal memuat metadata: " + err.message));
}

async function hapusRilisDecline(id, judulLagu) {
    if (confirm(`Apakah Anda yakin ingin menghapus pengajuan lagu "${judulLagu}" yang ditolak ini dari riwayat Anda?`)) {
        try {
            await db.collection('releases').doc(id).delete();
            alert("Rilis berhasil dihapus dari daftar.");
        } catch (e) {
            alert("Gagal menghapus data: " + e.message);
        }
    }
}

function cekFormatPaypalRealtime() {
    const emailInput = document.getElementById('wd-paypal-email');
    const errEl = document.getElementById('wd-email-error');
    if (!emailInput || !errEl) return;

    const val = emailInput.value.trim();
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

    if (val.length > 0 && !emailRegex.test(val)) {
        errEl.classList.remove('hidden');
        emailInput.style.borderColor = '#ff4d4d';
    } else {
        errEl.classList.add('hidden');
        emailInput.style.borderColor = '#2c2c2c';
    }
}
