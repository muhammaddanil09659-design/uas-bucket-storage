const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'project-bucket-storage', 'public')));
const bucketsConfig = {
    'bucket-akademik': ['Data_Mahasiswa', 'Data_Nilai', 'Kartu_Rencana_Studi', 'Transkrip_Nilai'],
    'bucket-dosen': ['Data_Dosen', 'RPS', 'Materi_Pengajaran'],
    'bucket-materi': ['Materi_Umum', 'Tugas', 'Ujian'],
    'bucket-administrasi': ['Surat_Menyurat', 'Keuangan', 'Inventaris'],
    'bucket-arsip': ['Arsip_2025', 'Arsip_2026']
};

const baseUploadDir = process.env.VERCEL ? '/tmp/uploads' : path.join(__dirname, 'uploads');
const tempDir = path.join(baseUploadDir, 'temp');

try {
    if (!fs.existsSync(baseUploadDir)) fs.mkdirSync(baseUploadDir, { recursive: true });
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
    for (const [bucket, folders] of Object.entries(bucketsConfig)) {
        const bucketPath = path.join(baseUploadDir, bucket);
        if (!fs.existsSync(bucketPath)) fs.mkdirSync(bucketPath, { recursive: true });
        for (const folder of folders) {
            const folderPath = path.join(bucketPath, folder);
            if (!fs.existsSync(folderPath)) fs.mkdirSync(folderPath, { recursive: true });
        }
    }
} catch (e) {
    console.log('Skip folder init:', e.message);
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        try {
            if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
            cb(null, tempDir);
        } catch (e) { cb(e); }
    },
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

app.get('/api/buckets', (req, res) => res.json(bucketsConfig));

app.post('/api/upload', upload.single('file'), (req, res) => {
    try {
        const { bucket, folder } = req.body;
        if (!bucket || !folder) return res.status(400).json({ success: false, message: 'Pilih bucket & folder!' });
        if (!req.file) return res.status(400).json({ success: false, message: 'Tidak ada file!' });
        const destPath = path.join(baseUploadDir, bucket, folder);
        if (!fs.existsSync(destPath)) fs.mkdirSync(destPath, { recursive: true });
        fs.renameSync(req.file.path, path.join(destPath, req.file.originalname));
        res.json({ success: true, message: 'File berhasil diunggah!', file: req.file });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/api/files/:bucket/:folder', (req, res) => {
    const { bucket, folder } = req.params;
    const dirPath = path.join(baseUploadDir, bucket, folder);
    if (!fs.existsSync(dirPath)) return res.json([]);
    const files = fs.readdirSync(dirPath).map(filename => {
        const stats = fs.statSync(path.join(dirPath, filename));
        return { name: filename, size: (stats.size / 1024).toFixed(2) + ' KB', url: `/uploads/${bucket}/${folder}/${encodeURIComponent(filename)}` };
    });
    res.json(files);
});

app.get('/api/search', (req, res) => {
    const { query } = req.query;
    if (!query) return res.json([]);
    const results = [];
    const searchLower = query.toLowerCase();
    for (const bucket of Object.keys(bucketsConfig)) {
        const bucketPath = path.join(baseUploadDir, bucket);
        if (fs.existsSync(bucketPath)) {
            for (const folder of fs.readdirSync(bucketPath)) {
                const folderPath = path.join(bucketPath, folder);
                if (fs.statSync(folderPath).isDirectory()) {
                    for (const file of fs.readdirSync(folderPath)) {
                        if (file.toLowerCase().includes(searchLower)) {
                            results.push({ bucket, folder, name: file, url: `/uploads/${bucket}/${folder}/${encodeURIComponent(file)}` });
                        }
                    }
                }
            }
        }
    }
    res.json(results);
});

app.use('/uploads', express.static(baseUploadDir));

module.exports = app;

if (require.main === module) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => console.log(`Server berjalan di http://localhost:${PORT}`));
}
