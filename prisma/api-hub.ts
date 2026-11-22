import type { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";

/**
 * Seeder katalog API Hub: endpoint dan API key.
 *
 * Sebelumnya `prisma/seed.ts` hanya mengisi `sso_apps`, sehingga setiap kali
 * database di-seed ulang, seluruh katalog endpoint dan API key hilang dan harus
 * dibuat manual lewat panel. Modul ini membuat keduanya idempoten:
 *
 * - Endpoint dikenali lewat `endpoint` (unik), jadi menjalankan seed berkali-kali
 *   hanya memperbarui keterangannya.
 * - API key dikenali lewat `name`, dan nilainya hanya ditulis saat baris pertama
 *   kali dibuat. Menjalankan ulang seed TIDAK menimpa kunci yang sudah beredar
 *   di `.env` aplikasi cabang.
 */

interface DefinisiEndpoint {
  name: string;
  description: string;
  endpoint: string;
  method: string;
  sourceApp: string;
  category: string;
  exampleRequest: string;
  exampleResponse: string;
  isPublic: boolean;
}

interface DefinisiKunci {
  name: string;
  description: string;
  /** Client ID aplikasi pemilik pada tabel `sso_apps`. */
  clientId: string;
  /** Nama variabel `.env` tempat kunci ini dipakai, untuk pesan konsol. */
  envKey: string;
  /** Alamat endpoint yang boleh dipanggil kunci ini. */
  endpointDiizinkan: string[];
}

/**
 * Katalog endpoint.
 *
 * Dua entri terakhir sengaja berpasangan: aplikasi cabang memanggil versi
 * `/api/v2/website/organisasi` milik ONE UNUSU, lalu ONE UNUSU meneruskannya ke
 * `/api/v1/public/organisasi` milik Portal Prodi. Pemanggil tidak perlu tahu
 * bahwa data aslinya berasal dari Portal Prodi.
 */
export const ENDPOINT_API_HUB: readonly DefinisiEndpoint[] = [
  {
    name: "Daftar Pengguna ONE UNUSU",
    description:
      "Direktori pengguna untuk aplikasi cabang. Filter opsional: search (2–100 karakter), role, excludeRole, fakultas, prodi, limit. Kirim ids (1–50 ID) tanpa filter lain untuk verifikasi pilihan; respons menyertakan status aktif dan ID yang tidak ditemukan. Field biografi dikirim sebagai teks polos (penanda format editor dihilangkan).",
    endpoint: "/api/v2/website/users",
    method: "POST",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest:
      'POST /api/v2/website/users\nAuthorization: Bearer unusu_sec_...\n\n{"search":"sep","role":"DOSEN","limit":10}\n\nAtau berdasarkan ID (tanpa filter lain):\n{"ids":[38,50]}',
    exampleResponse:
      '{"status":true,"data":[{"id":12,"username":"septi","nama":"SEPTIARINI ZULIATI","email":"septi@unusu.ac.id","noHp":"08...","nim":null,"nidn":"...","nip":null,"fakultas":"Fakultas Ilmu Komputer","prodi":"Teknik Informatika","jenisKelamin":"P","avatar":null,"isActive":true,"biografi":"Junaidi merupakan dosen bidang Ilmu Komputer...\\n• Pemrograman Visual\\n• Jaringan Komputer"}],"meta":{"total":1,"limit":10,"search":"sep"}}',
    isPublic: false,
  },
  {
    name: "Daftar Fakultas & Program Studi",
    description:
      "Hierarki fakultas beserta program studi di dalamnya, berbentuk bersarang. Sumber datanya Portal Prodi UNUSU. Hasil di-cache 5 menit.",
    endpoint: "/api/v2/website/organisasi",
    method: "GET",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest:
      "GET /api/v2/website/organisasi\nAuthorization: Bearer unusu_sec_...",
    exampleResponse:
      '{"status":true,"data":[{"id":1,"kode":"FIK","nama":"Fakultas Ilmu Komputer","slug":"fakultas-ilmu-komputer","urutan":1,"prodi":[{"id":1,"kode":"TIF","nama":"Teknik Informatika","slug":"teknik-informatika","jenjang":"S1","urutan":0}]}],"meta":{"totalFakultas":6,"totalProdi":14,"sumber":"Portal Prodi UNUSU","cache":false}}',
    isPublic: false,
  },
  {
    name: "Daftar Fakultas & Program Studi (Portal Prodi)",
    description:
      "Endpoint asal di Portal Prodi UNUSU. Dipanggil ONE UNUSU secara server-ke-server memakai PRODI_API_KEY. Aplikasi cabang tidak perlu memanggil ini langsung.",
    endpoint: "/api/v1/public/organisasi",
    method: "POST",
    sourceApp: "PRODI_UNUSU",
    category: "data",
    exampleRequest:
      "POST http://localhost:5010/api/v1/public/organisasi\nAuthorization: Bearer prodi_sec_...",
    exampleResponse:
      '{"success":true,"data":[{"id":1,"kode":"FIK","nama":"Fakultas Ilmu Komputer","slug":"fakultas-ilmu-komputer","urutan":1,"prodi":[{"id":1,"kode":"TIF","nama":"Teknik Informatika","slug":"teknik-informatika","jenjang":"S1","urutan":0}]}],"meta":{"totalFakultas":6,"totalProdi":14,"sumber":"Portal Prodi UNUSU"}}',
    isPublic: false,
  },
  {
    name: "Arsip Dokumen LPM/LPPM",
    description:
      "Proxy server-to-server untuk membaca dokumen publik mutu LPM dan penelitian/pengabdian LPPM oleh aplikasi satelit dengan otorisasi client_id dan client_key.",
    endpoint: "/api/v2/website/dokumen",
    method: "POST",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest:
      'POST /api/v2/website/dokumen\nContent-Type: application/json\n\n{"client_id":"...","client_key":"...","sumber":"lpm","prodiCode":"TIF"}',
    exampleResponse:
      '{"status":true,"app":"lpm","data":[{"id":1,"judul":"Pedoman Akademik","nomor":"01/SK/2026","filePdfUrl":"https://..."}],"meta":{"total":1}}',
    isPublic: false,
  },
  {
    name: "Sarana Prasarana Kampus & Program Studi",
    description:
      "Proxy server-to-server untuk membaca sarana prasarana dari UNUSU Sarpras. Sertakan prodiCode untuk lingkup Program Studi, atau kosongkan untuk sarana prasarana lintas kampus / universitas.",
    endpoint: "/api/v2/website/sarpras",
    method: "POST",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest:
      'POST /api/v2/website/sarpras\nContent-Type: application/json\n\n{"client_id":"a9b8c7d6e5f40123","client_key":"...","lingkup":"universitas"}',
    exampleResponse:
      '{"status":true,"data":[{"id":"sarpras-1","kode":"LAB-01","nama":"Lab Komputer Dasar","jenis":"laboratorium","gedung":"Gedung A","fotoUrl":"https://..."}],"meta":{"total":1}}',
    isPublic: false,
  },
  {
    name: "Agregasi Berita Ekosistem UNUSU",
    description:
      "Proxy server-to-server berita terbit lintas fakultas dan program studi dari Portal Prodi UNUSU untuk Portal Utama dan aplikasi cabang. Hasil di-cache 3 menit.",
    endpoint: "/api/v2/website/berita",
    method: "GET",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest:
      "GET /api/v2/website/berita?limit=12\nAuthorization: Bearer unusu_sec_...",
    exampleResponse:
      '{"status":true,"data":[{"id":1,"judul":"Kegiatan Akademik UNUSU","slug":"kegiatan-akademik-unusu","kategori":"Teknik Informatika","prodiNama":"Teknik Informatika","url":"https://..."}],"meta":{"total":1,"limit":12,"sumber":"Portal Prodi UNUSU","cache":false}}',
    isPublic: false,
  },
  {
    name: "Detail Berita Berdasarkan Slug",
    description:
      "Detail satu berita terbit dari Portal Prodi UNUSU (isi lengkap dan galeri), dipakai portal utama untuk halaman baca di dalam domain sendiri.",
    endpoint: "/api/v2/website/berita/:slug",
    method: "GET",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest:
      "GET /api/v2/website/berita/kegiatan-akademik-unusu\nAuthorization: Bearer unusu_sec_...",
    exampleResponse:
      '{"status":true,"data":{"judul":"Kegiatan Akademik UNUSU","slug":"kegiatan-akademik-unusu","isi":"<p>...</p>","tanggal_publish":"2026-11-20","sumber":"prodi-unusu"}}',
    isPublic: false,
  },
  {
    name: "Kurikulum & Mata Kuliah Lintas Prodi",
    description:
      "Kurikulum aktif seluruh program studi beserta daftar mata kuliah, kredit SKS, dan tautan RPS publik. Filter opsional: prodi, year, semester, search, isActive.",
    endpoint: "/api/v1/inter-service/kurikulum-prodi",
    method: "GET",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest: "GET /api/v1/inter-service/kurikulum-prodi?prodi=TIF&isActive=true",
    exampleResponse:
      '{"success":true,"totalCurriculums":1,"curriculums":[{"id":4,"year":2024,"studyProgram":{"code":"TIF","name":"Teknik Informatika"},"totalCredits":144,"courses":[{"code":"TIF101","name":"Dasar Pemrograman","credits":3,"semesterNumber":1}]}]}',
    isPublic: true,
  },
  {
    name: "Arsip Dokumen LPM/LPPM",
    description:
      "Proxy server-to-server untuk membaca dokumen publik mutu LPM dan penelitian/pengabdian LPPM oleh aplikasi satelit dengan otorisasi client_id dan client_key.",
    endpoint: "/api/v2/website/dokumen",
    method: "POST",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest:
      'POST /api/v2/website/dokumen\nContent-Type: application/json\n\n{"client_id":"a9b8c7d6e5f40123","client_key":"...","sumber":"lpm","prodiCode":"TIF"}',
    exampleResponse:
      '{"status":true,"app":"lpm","data":[{"id":1,"judul":"Pedoman Akademik","nomor":"01/SK/2026","filePdfUrl":"https://..."}],"meta":{"total":1}}',
    isPublic: false,
  },
  {
    name: "Katalog Aplikasi SSO ONE UNUSU",
    description:
      "Daftar publik seluruh aplikasi aktif yang terhubung ke ekosistem SSO ONE UNUSU beserta origin, ikon, dan lencana kategori.",
    endpoint: "/api/applications/catalog",
    method: "GET",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest: "GET /api/applications/catalog",
    exampleResponse:
      '{"status":true,"data":[{"id":1,"clientId":"50e3ed28134b379d","name":"LMS UNUSU","badge":"Pembelajaran","origin":"http://localhost:5174"}]}',
    isPublic: true,
  },
  {
    name: "Direktori Layanan Kampus",
    description:
      "Daftar tautan layanan dan informasi kampus non-SSO yang dikelola pada portal ONE UNUSU.",
    endpoint: "/api/directories",
    method: "GET",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest: "GET /api/directories",
    exampleResponse:
      '{"status":true,"data":[{"id":1,"title":"SIAKAD UNUSU","url":"https://siakad.unusu.ac.id","category":"Akademik"}]}',
    isPublic: true,
  },
  {
    name: "Data Induk Dosen & Homebase",
    description:
      "Katalog publik data dosen aktif UNUSU lengkap dengan NIDN, homebase prodi, fakultas, jabatan akademik, dan tautan publikasi.",
    endpoint: "/api/v1/inter-service/dosen",
    method: "GET",
    sourceApp: "ONE_UNUSU",
    category: "data",
    exampleRequest: "GET /api/v1/inter-service/dosen?search=ahmad",
    exampleResponse:
      '{"status":true,"data":[{"id":12,"name":"Dr. Ahmad, M.Kom","nidn":"0101018801","studyProgramName":"Teknik Informatika","facultyName":"Fakultas Ilmu Komputer"}]}',
    isPublic: true,
  },
];

/**
 * API key bawaan.
 *
 * Kuncinya sengaja TIDAK ditulis di berkas ini. Saat seed dijalankan dan baris
 * belum ada, kunci dibuat acak lalu dicetak sekali ke konsol untuk disalin ke
 * `.env` aplikasi cabang. Bila baris sudah ada, nilainya dibiarkan apa adanya
 * sehingga aplikasi yang sedang berjalan tidak tiba-tiba kehilangan akses.
 */
export const KUNCI_API_HUB: readonly DefinisiKunci[] = [
  {
    name: "Direktori Pengguna — LPM UNUSU",
    description:
      "Token server-ke-server untuk pencarian direktori pengguna dan data organisasi ONE UNUSU.",
    clientId: "014813db6bffb39f",
    envKey: "lpm-unusu/.env → ONE_UNUSU_API_KEY",
    endpointDiizinkan: [
      "/api/v2/website/users",
      "/api/v2/website/organisasi",
    ],
  },
  {
    name: "Direktori Pengguna — LPPM UNUSU",
    description:
      "Token server-ke-server untuk pencarian direktori pengguna dan data organisasi ONE UNUSU.",
    clientId: "223ea0752e7619e2",
    envKey: "lppm-unusu/.env → ONE_UNUSU_API_KEY",
    endpointDiizinkan: [
      "/api/v2/website/users",
      "/api/v2/website/organisasi",
    ],
  },
  {
    name: "Direktori Pengguna — Portal Prodi UNUSU",
    description:
      "Token server-ke-server untuk pencarian direktori pengguna dan data organisasi ONE UNUSU.",
    clientId: "70c76ea9b5d5d3a8",
    envKey: "prodi-unusu/.env → ONE_UNUSU_API_KEY",
    endpointDiizinkan: [
      "/api/v2/website/users",
      "/api/v2/website/organisasi",
    ],
  },
  {
    name: "Direktori Pengguna — BAKSA UNUSU",
    description:
      "Token server-ke-server untuk pencarian direktori pengguna dan data organisasi ONE UNUSU.",
    clientId: "e18b6c47291a03df",
    envKey: "baksa-unusu/.env → ONE_UNUSU_API_KEY",
    endpointDiizinkan: [
      "/api/v2/website/users",
      "/api/v2/website/organisasi",
    ],
  },
  {
    name: "Direktori Pengguna — BAKSI UNUSU",
    description:
      "Token server-ke-server untuk pencarian direktori pengguna dan data organisasi ONE UNUSU.",
    clientId: "f29c7d58302b14ea",
    envKey: "baksi-unusu/.env → ONE_UNUSU_API_KEY",
    endpointDiizinkan: [
      "/api/v2/website/users",
      "/api/v2/website/organisasi",
    ],
  },
  {
    name: "Direktori Pengguna — LMS UNUSU",
    description:
      "Token server-ke-server untuk menambah akun dari direktori civitas pada Manajemen Pengguna LMS.",
    clientId: "50e3ed28134b379d",
    envKey: "unusu-lms/.env → DIREKTORI_API_KEY",
    endpointDiizinkan: ["/api/v2/website/users"],
  },
  {
    name: "Integrasi Hub — Portal Utama UNUSU",
    description:
      "Token server-ke-server Portal Utama UNUSU untuk membaca direktori civitas, organisasi fakultas/prodi, agregasi berita, dan detail berita dari API Hub ONE UNUSU.",
    clientId: "a9b8c7d6e5f40123",
    envKey: "unusu-portal-web/.env → ONE_UNUSU_API_KEY",
    endpointDiizinkan: [
      "/api/v2/website/users",
      "/api/v2/website/organisasi",
      "/api/v2/website/berita",
      "/api/v2/website/berita/:slug",
    ],
  },
];

/** Membuat kunci baru dengan format yang sama seperti yang dipakai server. */
function buatKunciApi(): string {
  return `unusu_sec_${randomBytes(20).toString("hex")}`;
}

/**
 * Mengisi katalog endpoint lalu memastikan setiap aplikasi cabang punya kuncinya.
 *
 * Dijalankan setelah `seedSsoApps` karena kunci perlu `appId` yang sudah ada.
 */
export async function seedApiHub(prisma: PrismaClient): Promise<void> {
  // ---------- 1. Endpoint ----------
  const idPerAlamat = new Map<string, number>();

  for (const definisi of ENDPOINT_API_HUB) {
    const baris = await prisma.apiEndpoint.upsert({
      where: { endpoint: definisi.endpoint },
      update: {
        name: definisi.name,
        description: definisi.description,
        method: definisi.method,
        sourceApp: definisi.sourceApp,
        category: definisi.category,
        exampleRequest: definisi.exampleRequest,
        exampleResponse: definisi.exampleResponse,
        isPublic: definisi.isPublic,
        isActive: true,
      },
      create: {
        name: definisi.name,
        description: definisi.description,
        endpoint: definisi.endpoint,
        method: definisi.method,
        sourceApp: definisi.sourceApp,
        category: definisi.category,
        exampleRequest: definisi.exampleRequest,
        exampleResponse: definisi.exampleResponse,
        isPublic: definisi.isPublic,
        isActive: true,
      },
      select: { id: true },
    });

    idPerAlamat.set(definisi.endpoint, baris.id);
  }

  // ---------- 2. API key ----------
  const kunciBaru: { name: string; envKey: string; key: string }[] = [];
  let kunciDiperluas = 0;

  for (const definisi of KUNCI_API_HUB) {
    const aplikasi = await prisma.ssoApp.findUnique({
      where: { clientId: definisi.clientId },
      select: { id: true },
    });

    if (!aplikasi) {
      console.warn(
        `  ! Aplikasi dengan clientId ${definisi.clientId} belum ada; kunci "${definisi.name}" dilewati.`
      );
      continue;
    }

    const idDiizinkan = definisi.endpointDiizinkan
      .map((alamat) => idPerAlamat.get(alamat))
      .filter((id): id is number => typeof id === "number");

    if (idDiizinkan.length !== definisi.endpointDiizinkan.length) {
      console.warn(
        `  ! Sebagian endpoint untuk kunci "${definisi.name}" tidak ada di katalog; cakupan izin tidak lengkap.`
      );
    }

    const allowedEndpoints = JSON.stringify(idDiizinkan);

    const sudahAda = await prisma.apiKey.findFirst({
      where: { name: definisi.name },
      select: { id: true, allowedEndpoints: true },
    });

    if (sudahAda) {
      // Kunci yang sudah beredar tidak pernah diganti; hanya cakupan endpoint
      // yang diselaraskan agar endpoint baru langsung dapat dipakai.
      if (sudahAda.allowedEndpoints !== allowedEndpoints) {
        await prisma.apiKey.update({
          where: { id: sudahAda.id },
          data: { allowedEndpoints },
        });
        kunciDiperluas += 1;
      }
      continue;
    }

    const kunci = buatKunciApi();
    await prisma.apiKey.create({
      data: {
        key: kunci,
        name: definisi.name,
        description: definisi.description,
        appId: aplikasi.id,
        allowedEndpoints,
        isActive: true,
        revoked: false,
      },
    });

    kunciBaru.push({ name: definisi.name, envKey: definisi.envKey, key: kunci });
  }

  console.log(
    `  Katalog endpoint: ${ENDPOINT_API_HUB.length} entri tersedia. ` +
      `API key: ${kunciBaru.length} baru, ${kunciDiperluas} diperluas.`
  );

  // ---------- 3. Verifikasi akses server-ke-server ----------
  // Setiap aplikasi yang butuh jalur server-ke-server harus memakai kunci
  // terdaftar, bukan rahasia lain: hanya kunci terdaftar yang dibatasi
  // `allowedEndpoints` dan tercatat di `api_usage_logs`.
  const aplikasiPemanggil = await prisma.ssoApp.findMany({
    where: { clientId: { in: KUNCI_API_HUB.map((k) => k.clientId) } },
    select: { id: true, clientId: true, nameApp: true, isActive: true },
  });

  const kunciTersimpan = await prisma.apiKey.findMany({
    where: { appId: { in: aplikasiPemanggil.map((a) => a.id) } },
    select: { appId: true, isActive: true, revoked: true, allowedEndpoints: true, usageCount: true },
    orderBy: { id: "asc" },
  });

  console.log("  Akses server-ke-server per aplikasi:");
  for (const definisi of KUNCI_API_HUB) {
    const aplikasi = aplikasiPemanggil.find((a) => a.clientId === definisi.clientId);
    if (!aplikasi) {
      console.log(`    ! ${definisi.name}: aplikasi belum terdaftar di sso_apps.`);
      continue;
    }

    const kunci = kunciTersimpan.find((k) => k.appId === aplikasi.id);
    if (!kunci) {
      console.log(`    ! ${aplikasi.nameApp}: belum punya API key terdaftar.`);
      continue;
    }
    if (kunci.revoked || !kunci.isActive) {
      console.log(`    ! ${aplikasi.nameApp}: API key ada tetapi ${kunci.revoked ? "sudah dicabut" : "nonaktif"}.`);
      continue;
    }

    let cakupan = 0;
    try {
      const daftar = JSON.parse(kunci.allowedEndpoints ?? "[]");
      cakupan = Array.isArray(daftar) ? daftar.length : 0;
    } catch {
      cakupan = 0;
    }

    const status = !aplikasi.isActive
      ? "aplikasi nonaktif"
      : cakupan === 0
        ? "izin endpoint kosong"
        : kunci.usageCount > 0
          ? `${kunci.usageCount} panggilan tercatat`
          : `belum pernah dipanggil — isi ${definisi.envKey}`;
    console.log(`    ${cakupan > 0 && aplikasi.isActive ? "✓" : "!"} ${aplikasi.nameApp}: ${cakupan} endpoint, ${status}.`);
  }

  if (kunciBaru.length > 0) {
    console.log("");
    console.log("  ============================================================");
    console.log("  API KEY BARU — salin ke .env aplikasi masing-masing.");
    console.log("  Nilai ini TIDAK akan ditampilkan lagi oleh seeder.");
    console.log("  ============================================================");
    for (const k of kunciBaru) {
      console.log(`  ${k.name}`);
      console.log(`    ${k.envKey}`);
      console.log(`    ${k.key}`);
    }
    console.log("  ============================================================");
    console.log("");
  }
}
