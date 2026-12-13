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

        // Isi info pengaturan akun
        const elSetEmail = document.getElementById('settings-account-email');
        const elSetUid = document.getElementById('settings-account-uid');
        if (elSetEmail) elSetEmail.innerText = user.email || '-';
        if (elSetUid) elSetUid.innerText = user.uid;

        // OTOMATIS TAMBAH DETAIL DATA USER TANPA MENGHAPUS SALDO ATAU FOTO CUSTOM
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
function login() { auth.signInWithPopup(provider).catch(err => alert("Gagal Login: " + err.message)); }
function logout() { 
    if(confirm("Yakin ingin keluar?")) {
        auth.signOut().then(() => location.reload()); 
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
// RILIS & TABEL DENGAN PAGINASI 10 LAGU PER HALAMAN (< 10/100 >)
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
            const statusLagu = d.status ? d.status.toLowerCase() : 'review';

            if (d.isNewStatus === true) {
                db.collection('releases').doc(docId).update({ isNewStatus: false });

                if (statusLagu === 'approve') {
                    alert(`🎉 Horey.. lagu anda "${d.title}" berhasil di approve, dan akan live beberapa jam dan kami telah berusaha untuk mengirim lagu anda ke seluruh dunia!`);
                } else if (statusLagu === 'decline') {
                    alert(`⚠️ Perhatian: Maaf, pengajuan lagu Anda yang berjudul "${d.title}" ditolak oleh tim kurator VanTone Store.`);
                }
            }

            list.push({ id: docId, ...d });
        });

        // Urutkan dari yang terbaru diunggah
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
        const statusLagu = d.status ? d.status.toLowerCase() : 'review';
        const thumbUrl = d.artworkLink || 'https://via.placeholder.com/44?text=♪';

        let dotClass = "dot-review"; 
        if (statusLagu === 'live' || statusLagu === 'approve') dotClass = "dot-live"; 
        if (statusLagu === 'decline') dotClass = "dot-decline"; 

        const aiBadge = (d.aiAudio || d.aiCover)
            ? `<span style="background:#262626; color:#ff759f; font-size:10px; padding:2px 6px; border-radius:4px; margin-left:6px;">AI Tag</span>`
            : "";

        let actionHTML = "-";
        if (statusLagu === 'live') {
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
                <td style="white-space:nowrap;">
                    <span class="status-dot ${dotClass}"></span>
                    <span style="font-size:12px; text-transform: capitalize;">${d.status}</span>
                </td>
                <td>${actionHTML}</td>
            </tr>`;
    });

    // Tampilkan tombol kecil paginasi (< 10/100 >) jika lagu sudah mencapai lebih dari 10 lagu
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
// ADMIN PANEL LOGIC (RILIS + DATABASE PROFIL ARTIS)
// ==========================================
function loadAdminPanel() {
    if (!isAdminUser(auth.currentUser)) return;
    loadAdminArtistProfiles();

    const adminList = document.getElementById('admin-release-list');
    if(!adminList) return;

    db.collection('releases').orderBy('timestamp', 'desc').onSnapshot(snap => {
        adminList.innerHTML = "<h3 style='margin: 20px 0 15px;'>Daftar Rilis Masuk</h3>";
        
        if(snap.empty) {
            adminList.innerHTML += "<p style='color:#999;'>Tidak ada rilis masuk.</p>";
            return;
        }

        snap.forEach(doc => {
            const d = doc.data();
            const linkAudio = d.audioLink || d.driveLink || "#";
            const linkArtwork = d.artworkLink || "https://via.placeholder.com/150?text=No+Artwork";
            const safeLyrics = d.lyrics ? d.lyrics.replace(/</g, "&lt;").replace(/>/g, "&gt;") : "";

            adminList.innerHTML += `
                <div class="card-light" style="border-bottom:1px solid #eee; padding:20px; background: #fff; margin-bottom: 15px; border-radius: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.05);">
                    <p style="margin:0"><strong>${d.title}</strong> - ${d.artist}</p>
                    
                    <p style="font-size:12px; color:#475569; margin: 6px 0; font-weight: 600;">
                        🌐 Bahasa Judul: <span style="color:#0f172a;">${d.titleLanguage || '-'}</span> | 🗣️ Bahasa Lirik: <span style="color:#0f172a;">${d.lyricsLanguage || '-'}</span> | 🔞 Explicit: <span style="color:#0f172a;">${d.explicitContent || 'No'}</span>
                    </p>

                    <p style="font-size:12px; color:#475569; margin: 6px 0; font-weight: 600;">
                        🎤 Role: <span style="color:#ff0050;">${d.performerRole || 'Vocals'}</span> | ✍️ Penulis: <span style="color:#ff0050;">${d.writer || '-'}</span> | 🎛️ Produser: <span style="color:#ff0050;">${d.producer || '-'}</span>
                    </p>

                    <p style="font-size:12px; color:#475569; margin: 6px 0; font-weight: 600;">
                        🤖 AI Cover: <span style="color:${d.aiCover ? '#ff0050' : '#16a34a'};">${d.aiCover ? 'YES' : 'NO'}</span> | 🤖 AI Audio/Vocals: <span style="color:${d.aiAudio ? '#ff0050' : '#16a34a'};">${d.aiAudio ? 'YES' : 'NO'}</span>
                    </p>
                    
                    <p style="font-size:12px; color:#666; margin: 2px 0;">User: ${d.email} | Genre: ${d.genre || '-'} | Rilis: ${d.releaseDate || '-'}</p>
                    
                    ${safeLyrics ? `
                    <details style="margin: 8px 0; font-size: 12px;">
                        <summary style="cursor:pointer; font-weight:700; color:#ff0050;">📜 Lihat Lirik Lagu</summary>
                        <pre style="white-space:pre-wrap; background:#f1f5f9; color:#0f172a; padding:10px; border-radius:6px; margin-top:6px; font-family:inherit;">${safeLyrics}</pre>
                    </details>` : ''}

                    <div style="background:#f5f5f5; padding:8px; border-radius:6px; margin: 10px 0;">
                        <span style="font-size:11px; color:#555;">UID Artis: <strong>${d.uid}</strong></span>
                        <button onclick="navigator.clipboard.writeText('${d.uid}'); alert('UID dicopy!')" style="font-size:9px; margin-left:5px; cursor:pointer;">Copy</button>
                    </div>

                    <div style="margin: 15px 0; background: #fafafa; padding: 12px; border-radius: 8px; border: 1px solid #eaeaea;">
                        <p style="font-size:11px; margin: 0 0 5px; color: #555; font-weight: bold;">🎨 Artwork Cover (Klik untuk Perbesar):</p>
                        <a href="${linkArtwork}" target="_blank" style="display: inline-block; margin-bottom: 12px;">
                            <img src="${linkArtwork}" style="width: 100px; height: 100px; object-fit: cover; border-radius: 6px; border: 1px solid #ddd; display: block;" alt="Artwork Admin">
                        </a>
                        
                        <p style="font-size:11px; margin: 0 0 5px; color: #555; font-weight: bold;">🎵 Audio Pemutar (Format: MP3):</p>
                        <audio controls style="width: 100%; max-width: 280px; height: 32px; display: block;">
                            <source src="${linkAudio}" type="audio/mpeg">
                        </audio>
                    </div>
                    
                    <div class="admin-controls" style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">
                        <button style="background:#4CAF50; color:white; border:none; padding:8px; border-radius:6px; cursor:pointer; font-size:11px; font-weight:bold;" onclick="updateStatus('${doc.id}', 'Approve')">APPROVE</button>
                        <button style="background:#2196F3; color:white; border:none; padding:8px; border-radius:6px; cursor:pointer; font-size:11px; font-weight:bold;" onclick="updateStatus('${doc.id}', 'Live')">SET LIVE</button>
                        <button style="background:#f44336; color:white; border:none; padding:8px; border-radius:6px; cursor:pointer; font-size:11px; font-weight:bold;" onclick="updateStatus('${doc.id}', 'Decline')">DECLINE</button>
                        <button style="background:#333; color:white; border:none; padding:8px; border-radius:6px; cursor:pointer; font-size:11px; font-weight:bold;" onclick="updateStatus('${doc.id}', 'Take Down')">TAKE DOWN</button>
                    </div>
                </div>`;
        });
    });
}

function loadAdminArtistProfiles() {
    if (!isAdminUser(auth.currentUser)) return;
    const container = document.getElementById('admin-artist-profiles-list');
    if (!container) return;

    db.collection('users').onSnapshot(snap => {
        let html = `<h3 style="margin-bottom: 14px; color: var(--primary);">Database Profil &amp; Legal Artis (${snap.size} Akun)</h3>`;
        if (snap.empty) {
            html += `<p style="color:#999;">Belum ada data pengguna.</p>`;
            container.innerHTML = html;
            return;
        }

        html += `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 14px;">`;
        snap.forEach(doc => {
            const u = doc.data();
            const uid = u.uid || doc.id;
            const stageName = u.artistStageName || u.name || '-';
            const avatar = u.customAvatarUrl || u.photoURL || 'https://via.placeholder.com/80';
            const legalStatus = (u.legalName && u.idNumber)
                ? `<span style="background:#14532d; color:#4ade80; padding:2px 8px; border-radius:6px; font-size:10px; font-weight:700;">Legal Lengkap</span>`
                : `<span style="background:#3f3f46; color:#d4d4d8; padding:2px 8px; border-radius:6px; font-size:10px;">Belum Lengkap</span>`;

            html += `
                <div style="background:#181818; border:1px solid #2a2a2a; border-radius:14px; padding:16px;">
                    <div style="display:flex; align-items:center; gap:12px; margin-bottom:12px;">
                        <a href="${avatar}" target="_blank" title="Buka Foto 500x500">
                            <img src="${avatar}" style="width:54px; height:54px; border-radius:50%; object-fit:cover; border:1px solid #444;">
                        </a>
                        <div style="min-width:0; flex:1;">
                            <div style="font-weight:800; color:#fff; font-size:15px;">${stageName}</div>
                            <div style="font-size:11px; color:#a0a0a0; overflow:hidden; text-overflow:ellipsis;">${u.email || '-'}</div>
                            <div style="margin-top:4px;">${legalStatus}</div>
                        </div>
                    </div>

                    <div style="font-size:12px; color:#d4d4d8; line-height:1.65; border-top:1px solid #262626; padding-top:10px;">
                        <div><strong>Telepon:</strong> ${u.phone || '-'}</div>
                        <div><strong>Tgl Lahir:</strong> ${u.dob || '-'} | <strong>Wilayah:</strong> ${u.region || '-'}</div>
                        <div><strong>TikTok:</strong> ${u.tiktok || '-'}</div>
                        <div><strong>Nama Resmi:</strong> ${u.legalName || '-'}</div>
                        <div><strong>Identitas:</strong> ${u.idType || 'KTP'} — <span style="color:#ff759f; font-weight:700;">${u.idNumber || '-'}</span></div>
                        <div><strong>Saldo:</strong> <span style="color:#2ecc71; font-weight:700;">$${parseFloat(u.balance || 0).toFixed(2)}</span></div>
                    </div>

                    <div style="margin-top:10px; padding-top:8px; border-top:1px solid #262626; display:flex; justify-content:space-between; align-items:center; gap:6px;">
                        <span style="font-size:10px; color:#777; font-family:monospace; overflow:hidden; text-overflow:ellipsis;">${uid}</span>
                        <button onclick="navigator.clipboard.writeText('${uid}'); alert('UID Artis dicopy!')" style="background:#262626; color:#fff; border:none; padding:4px 10px; border-radius:6px; font-size:10px; cursor:pointer; flex-shrink:0;">Copy UID</button>
                    </div>
                </div>
            `;
        });
        html += `</div>`;
        container.innerHTML = html;
    });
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
        document.getElementById('admin-user-id').value = "";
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
            alert("Status berhasil diperbarui!");
        } catch (e) {
            alert("Gagal memperbarui status.");
        }
    }
}

// Handler Dropdown & UI FAQ
window.onclick = function(event) {
    const dropdown = document.getElementById('profile-dropdown');
    if (dropdown && dropdown.classList.contains('active')) {
        if (!event.target.closest('.profile-trigger')) dropdown.classList.remove('active');
    }
};

document.querySelectorAll('.faq-question').forEach(btn => {
    btn.addEventListener('click', () => btn.parentElement.classList.toggle('active'));
});

// ==========================================
// LOGIKA INSTANT PREVIEW AUDIO & ARTWORK
// ==========================================
document.getElementById('audio-file').addEventListener('change', function(event) {
    const file = event.target.files[0];
    const previewContainer = document.getElementById('audio-preview-container');
    const player = document.getElementById('audio-preview-player');
    if (file && previewContainer && player) {
        player.src = URL.createObjectURL(file);
        previewContainer.classList.remove('hidden');
    }
});

document.getElementById('artwork-file').addEventListener('change', async function(event) {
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
// LOGIKA USER: MEMUAT ANALITIK & GRAFIK
// ==========================================
let myChartInstance = null;

function loadUserAnalytics(uid) {
    const royaltyTable = document.getElementById('royalty-table-body');
    if (!royaltyTable) return;

    db.collection('analytics').where('uid', '==', uid).onSnapshot(snap => {
        if (snap.empty) return;
        royaltyTable.innerHTML = "";
        let totalStreams = 0;
        let topSongName = "-";
        let maxStreams = 0;
        let monthlyData = { "April": 0, "Mei": 0, "Juni": 0 }; 

        snap.forEach(doc => {
            const d = doc.data();
            totalStreams += parseInt(d.streams || 0);

            if (parseInt(d.streams || 0) > maxStreams) {
                maxStreams = d.streams;
                topSongName = d.title;
            }
            monthlyData["Juni"] += parseInt(d.streams || 0); 

            royaltyTable.innerHTML += `
                <tr>
                    <td style="font-weight:700; font-size:13px;">${d.title}</td>
                    <td><span style="background:#e3f2fd; color:#0d47a1; padding:3px 8px; border-radius:12px; font-size:11px; font-weight:bold;">${d.topPlatform || 'Spotify'}</span></td>
                    <td style="font-weight:600;">${parseInt(d.streams).toLocaleString('id-ID')} Streams</td>
                    <td style="font-weight:800; color:#2e7d32;">+$${parseFloat(d.amount || 0).toFixed(2)}</td>
                </tr>`;
        });

        document.getElementById('total-streams-display').innerText = totalStreams.toLocaleString('id-ID');
        document.getElementById('top-song-display').innerText = topSongName;
        renderAnalyticsChart(Object.keys(monthlyData), Object.values(monthlyData));
    });
}

function renderAnalyticsChart(labels, dataValues) {
    const ctx = document.getElementById('analyticsChart');
    if (!ctx) return;

    if (myChartInstance) myChartInstance.destroy();

    myChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Total Pemutaran Musik',
                data: dataValues,
                borderColor: '#ff0050', 
                backgroundColor: 'rgba(255, 0, 80, 0.1)',
                borderWidth: 3,
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, grid: { display: false } },
                x: { grid: { display: false } }
            }
        }
    });
}

// ==========================================
// LOGIKA ADMIN: INPUT ROYALTI & ANALITIK
// ==========================================
async function submitRoyaltyAndAnalytics() {
    if (!isAdminUser(auth.currentUser)) return alert("Akses ditolak.");
    const uid = document.getElementById('admin-royalty-uid').value.trim();
    const title = document.getElementById('admin-royalty-title').value.trim();
    const platform = document.getElementById('admin-royalty-platform').value.trim();
    const streams = parseInt(document.getElementById('admin-royalty-streams').value);
    const amount = parseFloat(document.getElementById('admin-royalty-amount').value);

    if(!uid || !title || !platform || isNaN(streams) || isNaN(amount)) {
        return alert("Mohon isi semua kolom input data royalti secara valid!");
    }

    try {
        await db.collection('analytics').add({
            uid, title, topPlatform: platform, streams, amount,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });

        const userRef = db.collection('users').doc(uid);
        const userDoc = await userRef.get();
        let currentBalance = 0;
        
        if (userDoc.exists) currentBalance = parseFloat(userDoc.data().balance || 0);

        await userRef.set({
            balance: currentBalance + amount,
            lastUpdate: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        alert(`Sukses! Data royalti disimpan, saldo bertambah $${amount}`);
        
        document.getElementById('admin-royalty-uid').value = "";
        document.getElementById('admin-royalty-title').value = "";
        document.getElementById('admin-royalty-platform').value = "";
        document.getElementById('admin-royalty-streams').value = "";
        document.getElementById('admin-royalty-amount').value = "";
    } catch (e) {
        alert("Gagal memproses royalti: " + e.message);
    }
}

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
