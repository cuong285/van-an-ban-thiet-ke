/* Bản 4 · Figma 2026 chỉnh theo audit. Một trang, đổi trang bằng hash.
   Dữ liệu: window.VA từ ../chung/du-lieu.js. Trường thiếu thì bịa ở đây, có ghi nhãn "mẫu". */
(function () {
  'use strict';

  var VA = window.VA;
  var CT = VA.cong_ty;
  var main = document.getElementById('noi-dung');
  var giamCD = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var UP = 'https://vanantravel.vn/uploads/';

  /* ---------- Tiện ích ---------- */
  function $(s, g) { return (g || document).querySelector(s); }
  function $$(s, g) { return Array.prototype.slice.call((g || document).querySelectorAll(s)); }
  function e(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var soVN = new Intl.NumberFormat('vi-VN');
  function tien(n) { return soVN.format(Math.round(n)) + 'đ'; }
  function soThap(n) { return String(n).replace('.', ','); }
  function khongDau(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  function taoNgay(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  var THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  function ngayVN(s, coNam) {
    var p = s.split('-');
    return p[2] + '/' + p[1] + (coNam ? '/' + p[0] : '');
  }
  function thuCua(s) { return THU[taoNgay(s).getDay()]; }
  function nhanThang(t) {
    var p = t.split('-');
    return 'Tháng ' + (+p[1]) + (p[0] !== '2026' ? '/' + p[0] : '');
  }
  function homNay() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  var NAM_NAY = new Date().getFullYear();
  var NAM_THANH_LAP = +CT.thanh_lap.split('/')[1];

  /* Lưu tạm luồng đặt và báo giá: chỉ để xem lại sau khi bấm gửi. */
  var S = { datCho: null, baoGia: null };
  try { var luu = JSON.parse(sessionStorage.getItem('ban4') || '{}'); S.datCho = luu.datCho || null; S.baoGia = luu.baoGia || null; } catch (x) { /* không có bộ nhớ thì thôi */ }
  function ghiS() { try { sessionStorage.setItem('ban4', JSON.stringify(S)); } catch (x) { /* bỏ qua */ } }

  /* ---------- Chuẩn hoá dữ liệu (audit việc 7 và 12: một nguồn số liệu, soát chữ) ---------- */
  function sach(s) {
    return String(s || '')
      .replace(/\s*(LH|Liên hệ ngay|Liên hệ|Hotline)\s*[:.]?\s*[\d .\-\/]{9,}.*$/i, '')
      .replace(/\b0\d{2}[\d .\-]{7,10}\b/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  /* QĐ-65: chữ thường thay khối IN HOA */
  function boInHoa(s) {
    s = String(s || '');
    var chu = s.replace(/[^A-Za-zÀ-ỹ]/g, '');
    if (chu.length > 15 && chu.replace(/[^A-ZÀ-ÝĂĐĨŨƠƯẠ-Ỹ]/g, '').length / chu.length > 0.6) {
      s = s.toLowerCase();
      return s.charAt(0).toUpperCase() + s.slice(1);
    }
    return s;
  }
  var TU_NHO = ['và', 'về', 'đi', 'tới', 'đến', 'từ', 'ăn', 'của', 'tại', 'trên', 'by', 'the'];
  function hoaChuDau(s) {
    return s.split(' ').map(function (w, i) {
      if (!w) return w;
      if (i > 0 && TU_NHO.indexOf(w.toLowerCase()) >= 0) return w.toLowerCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }
  function tachNgay(s, i) {
    var m = String(s).match(/^ngày\s*0?(\d+)\s*[:.\-–]?\s*(.*)$/i);
    var con = m ? m[2] : s;
    var bua = '';
    var b = con.match(/\(([^)]*)\)\s*$/);
    if (b) { bua = b[1]; con = con.slice(0, b.index).trim(); }
    con = con.replace(/\s*[-–]\s*/g, ' – ').replace(/[:–\s]+$/, '');
    return { so: m ? +m[1] : i + 1, ten: hoaChuDau(con.toLowerCase()), bua: bua ? bua.charAt(0).toUpperCase() + bua.slice(1) : '' };
  }
  function chuanThoiGian(t) {
    var s = String(t.thoi_gian || '').replace(/\s*-\s*/g, ' ').trim();
    var n = (t.lich_trinh || []).length;
    var m = s.match(/(\d+)\s*ngày/);
    if (n > 1 && (!m || +m[1] !== n)) s = n + ' ngày ' + (n - 1) + ' đêm';
    if (!s) s = n <= 1 ? '1 ngày' : n + ' ngày ' + (n - 1) + ' đêm';
    return s;
  }

  /* Ảnh mỗi ngày lịch trình: dữ liệu khai n.anh = { src, chu_thich, sau_muc } thì dùng;
     chưa khai thì lấy lần lượt ảnh của tour (bỏ ảnh bìa), chú thích là điểm đến của ngày, đặt sau mốc giờ đầu tiên. */
  function anhChoNgay(t, n, h, i) {
    var k = n.anh || {};
    var ds = t.anh.length > 1 ? t.anh.slice(1) : t.anh;
    var noi = h.ten.split(' – ').map(function (p) { return p.trim(); }).filter(function (p) { return p && !/^hà nội$/i.test(p); });
    return { src: k.src || ds[i % ds.length], chu_thich: k.chu_thich || noi[noi.length - 1] || t.diem_den, sau_muc: k.sau_muc != null ? k.sau_muc : 1 };
  }
  var TOUR = VA.tour.map(function (t) {
    var x = Object.assign({}, t);
    x.thoi_gian = chuanThoiGian(t);
    x.phuong_tien = String(t.phuong_tien || '').replace(/\boto\b/gi, 'ô tô').replace(/^./, function (c) { return c.toUpperCase(); });
    x.tom_tat = sach(t.tom_tat);
    var tg = x.tom_tat.match(/Thời gian:\s*([^.]+)/);
    if (boInHoa(x.tom_tat) !== x.tom_tat || (tg && tg[1].trim() !== x.thoi_gian) || (/Mai Châu/.test(x.tom_tat) && t.diem_den !== 'Mai Châu') || x.tom_tat.length < 40) {
      x.tom_tat = x.ten + ': ' + x.thoi_gian + ', khởi hành từ ' + x.khoi_hanh + (x.phuong_tien ? ' bằng ' + x.phuong_tien.toLowerCase() : '') + '. Hướng dẫn viên Vạn An đi cùng đoàn suốt tuyến.';
    }
    x.bao_gom = t.bao_gom.map(boInHoa);
    x.khong_bao_gom = t.khong_bao_gom.map(boInHoa);
    x.ngay = (t.lich_trinh || []).map(function (n, i) { var h = tachNgay(n.tieu_de, i); h.muc = n.muc.map(boInHoa); h.khach_san = n.khach_san; h.anh = anhChoNgay(t, n, h, i); return h; });
    x.gia_tu = Math.min.apply(null, [t.gia_tu].concat(t.lich_khoi_hanh.map(function (l) { return l.gia; })));
    x.gia_tre_em = Math.round(x.gia_tu * 0.7 / 1000) * 1000;
    if (!x.noi_bat || !x.noi_bat.length) {
      var noi = [];
      x.ngay.forEach(function (n) { n.ten.split(' – ').forEach(function (p) { p = p.trim(); if (p && !/^hà nội$/i.test(p) && noi.indexOf(p) < 0 && noi.length < 5) noi.push(p); }); });
      x.noi_bat = [];
      if (noi.length) x.noi_bat.push('Đi qua: ' + noi.join(', '));
      x.noi_bat.push(x.thoi_gian + ', khởi hành từ ' + x.khoi_hanh);
      if (x.phuong_tien) x.noi_bat.push('Di chuyển bằng ' + x.phuong_tien.toLowerCase());
      x.noi_bat.push('Hướng dẫn viên đi cùng đoàn suốt tuyến');
    }
    return x;
  });
  var TOUR_ID = {};
  TOUR.forEach(function (t) { TOUR_ID[t.id] = t; });
  var KS_ID = {};
  VA.khach_san.forEach(function (k) { KS_ID[k.id] = k; });

  var TEN_DIEM = {};
  var DEM_DIEM = {};
  TOUR.forEach(function (t) { TEN_DIEM[t.diem_den_slug] = t.diem_den; DEM_DIEM[t.diem_den_slug] = (DEM_DIEM[t.diem_den_slug] || 0) + 1; });

  /* Nhóm điểm đến theo vùng (khung 207 vẽ lại bằng tên thật, mỗi nhóm tối đa 8 tên). Bắc Trung Bộ đứng trước (QĐ-26). */
  var VUNG = [
    { ten: 'Bắc Trung Bộ', nhom: [['Biển Thanh Hóa', ['sam-son', 'hai-tien']], ['Nghệ An, Hà Tĩnh', ['cua-lo', 'thien-cam']], ['Núi rừng Thanh Hóa', ['pu-luong']]] },
    { ten: 'Miền Bắc', nhom: [['Quanh Hà Nội', ['ha-noi', 'ninh-binh', 'hoa-binh', 'quang-ninh']], ['Biển đảo Đông Bắc', ['ha-long', 'cat-ba', 'co-to']], ['Tây Bắc', ['sapa', 'ha-giang', 'moc-chau']]] },
    { ten: 'Miền Trung, Nam', nhom: [['Miền Trung', ['da-nang', 'quy-nhon']], ['Miền Nam', ['phu-quoc', 'con-dao', 'da-lat']]] }
  ];
  var VUNG_QT = [{ ten: 'Quốc tế', nhom: [['Đông Bắc Á', ['nhat-ban', 'han-quoc', 'trung-quoc', 'dai-loan']], ['Đông Nam Á', ['thai-lan', 'singapore', 'campuchia', 'lao']], ['Trung Đông', ['dubai']]] }];
  var THU_TU_DIEM = [];
  VUNG.concat(VUNG_QT).forEach(function (v) { v.nhom.forEach(function (n) { THU_TU_DIEM = THU_TU_DIEM.concat(n[1]); }); });

  var THANG = [];
  TOUR.forEach(function (t) { t.lich_khoi_hanh.forEach(function (l) { var m = l.ngay.slice(0, 7); if (THANG.indexOf(m) < 0) THANG.push(m); }); });
  THANG.sort();

  /* Ảnh đoàn thật trên site cũ, dùng cho khối khách đoàn thay ảnh Bali (audit mục 12). */
  var ANH_DOAN = {
    bien: UP + 'tour/team/img-04772.jpg',
    tro_choi: UP + 'tour/team/img-19121.jpg',
    gala: UP + 'tour/team/img-1672.jpg',
    vong: UP + 'tour/team/img-05421.jpg',
    khach: UP + 'khach-hang/chung-khoan-nh/981a3435.jpg'
  };
  var DV_ANH = { 'cong-doan': ANH_DOAN.bien, 'teambuilding': ANH_DOAN.tro_choi, 'hoi-nghi': ANH_DOAN.gala, 'khen-thuong': UP + 'tour/nhat-ban/tour-kham-pha-nhat-ban-mua-thu-2019-ha-noi-osaka-nara-kyoto-mt-fuji-tokyo-6-ngay-5-dem-bay-vietjet/chua-vang-kinkakuji-vanantravel.jpg' };
  var DICH_VU = VA.dich_vu_doan.map(function (d) { return Object.assign({}, d, { anh: DV_ANH[d.id] || d.anh }); });

  /* Cẩm nang: ảnh bìa đúng điểm đến (audit mục 28). Chọn tour theo tên điểm đến có trong tiêu đề. */
  var CN_DU_PHONG = { 'cong-doan': 'sam-son', 'teambuilding': 'hai-tien', 'ngan-sach': 'thien-cam' };
  var ANH_CN_DUNG = [];
  var CAM_NANG = VA.cam_nang.map(function (c) {
    var slug = null;
    Object.keys(TEN_DIEM).forEach(function (s) { if (!slug && c.tieu_de.indexOf(TEN_DIEM[s]) >= 0) slug = s; });
    if (!slug) Object.keys(CN_DU_PHONG).forEach(function (k) { if (!slug && c.id.indexOf(k) >= 0) slug = CN_DU_PHONG[k]; });
    var ds = TOUR.filter(function (t) { return t.diem_den_slug === slug; });
    var t = ds[0] || TOUR_ID[c.tour_lien_quan[0]];
    var vt = THU_TU_DIEM.indexOf(t.diem_den_slug);
    var khac = TOUR.filter(function (x) { return x.id !== t.id && x.nuoc_ngoai === t.nuoc_ngoai; })
      .sort(function (a, b) { return Math.abs(THU_TU_DIEM.indexOf(a.diem_den_slug) - vt) - Math.abs(THU_TU_DIEM.indexOf(b.diem_den_slug) - vt); });
    var kho = t.anh.concat(t.anh_them || [], ds[1] ? ds[1].anh : []);
    var bia = kho.filter(function (a) { return ANH_CN_DUNG.indexOf(a) < 0; })[0] || t.anh[0];
    ANH_CN_DUNG.push(bia);
    return Object.assign({}, c, {
      anh: bia, anh_giua: kho.filter(function (a) { return a !== bia; })[0] || bia,
      tour_lien_quan: [t.id, (ds[1] || khac[0]).id]
    });
  });
  /* Đánh giá: gắn đúng tour theo điểm đến nhắc trong lời khách (audit việc 12, đường dẫn sai trang) */
  var DANH_GIA = VA.danh_gia.map(function (d) {
    var id = d.tour_id;
    if (/lá đỏ/.test(d.noi_dung)) id = (TOUR.filter(function (t) { return /lá đỏ/.test(t.ten); })[0] || {}).id || id;
    else Object.keys(TEN_DIEM).some(function (s) { if (d.noi_dung.indexOf(TEN_DIEM[s]) >= 0) { id = TOUR.filter(function (t) { return t.diem_den_slug === s; })[0].id; return true; } return false; });
    return Object.assign({}, d, { tour_id: id });
  });
  /* Bài dài có cấu trúc (trường muc) nạp từ ../chung/bai-nhat-ban.js; thiếu file thì bỏ qua, id trùng thì giữ bài cũ */
  (window.VA_BAI_THEM || []).forEach(function (b) {
    if (!b || !b.id || CAM_NANG.some(function (x) { return x.id === b.id; })) return;
    var t = TOUR_ID[(b.tour_lien_quan || [])[0]] || TOUR[0];
    CAM_NANG.push(Object.assign({ anh_giua: b.anh, phut_doc: 6, ngay: '2026-11-03', tom_tat: '' }, b, {
      anh: b.anh || t.anh[0], tour_lien_quan: [t.id, ((b.tour_lien_quan || [])[1] && TOUR_ID[b.tour_lien_quan[1]]) ? b.tour_lien_quan[1] : t.id]
    }));
  });
  var CHUYEN_MUC = [];
  CAM_NANG.forEach(function (c) { if (CHUYEN_MUC.indexOf(c.chuyen_muc) < 0) CHUYEN_MUC.push(c.chuyen_muc); });

  function giaCuaNgay(t, ngay) { var l = t.lich_khoi_hanh.filter(function (x) { return x.ngay === ngay; })[0]; return l ? l.gia : t.gia_tu; }
  function lichCon(t) { return t.lich_khoi_hanh.filter(function (l) { return l.con_cho > 0; }); }
  function tourDungKs(id) {
    return TOUR.filter(function (t) { return t.khach_san.indexOf(id) >= 0 || t.ngay.some(function (n) { return n.khach_san === id; }); });
  }

  /* ---------- Mảnh dùng chung ---------- */
  function anh(src, alt, kieu, them, uuTien) {
    return '<div class="anh ' + (kieu || 'anh--43') + ' hien' + (them ? ' ' + them : '') + '"><img src="' + e(src) + '" alt="' + e(alt) + '" ' + (uuTien ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"') + ' decoding="async"></div>';
  }
  /* Meta description và JSON-LD theo trang: dựng khi vào route, gỡ khi rời route */
  var MO_TA_MAC_DINH = (document.querySelector('meta[name="description"]') || {}).content || '';
  var GOC_SEO = 'https://vanantravel.vn';
  function datMoTa(s) {
    var m = document.querySelector('meta[name="description"]');
    if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.appendChild(m); }
    m.content = s;
  }
  function datLd(mang) {
    var cu = document.getElementById('ld-trang');
    if (cu) cu.remove();
    if (!mang || !mang.length) return;
    var sc = document.createElement('script');
    sc.type = 'application/ld+json'; sc.id = 'ld-trang';
    sc.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': mang });
    document.head.appendChild(sc);
  }
  function urlTuyetDoi(src) { try { return new URL(src, location.href).href; } catch (x) { return src; } }
  function ldFaq(ds) {
    return { '@type': 'FAQPage', mainEntity: ds.map(function (q) { return { '@type': 'Question', name: q.hoi, acceptedAnswer: { '@type': 'Answer', text: q.dap } }; }) };
  }
  function ldCrumb(mang) {
    return { '@type': 'BreadcrumbList', itemListElement: mang.map(function (m, i) { return { '@type': 'ListItem', position: i + 1, name: m[0], item: GOC_SEO + m[1] }; }) };
  }
  function anhNgay(a) {
    return '<li class="lt-anh-o"><figure class="lt-anh">' + anh(a.src, a.chu_thich, 'anh--32') + '<figcaption>' + e(a.chu_thich) + '</figcaption></figure></li>';
  }
  function icon(ten) { return '<span class="i i-' + ten + '" aria-hidden="true"></span>'; }
  function saoDong(t) {
    return '<span class="sao-dong">' + icon('sao') + '<span><b>' + soThap(t.diem_danh_gia) + '</b> · ' + t.so_danh_gia + ' đánh giá · ' + soVN.format(t.da_di) + ' khách đã đi</span></span>';
  }
  function choCon(con, tong) {
    if (con === 0) return '<span class="cho-con cho-con--het">Hết chỗ</span>';
    var k = con <= 4 ? 'it' : 'nhieu';
    return '<span class="cho-con cho-con--' + k + '">Còn ' + con + (tong ? '/' + tong : '') + ' chỗ</span>';
  }
  function nhanLoai(t) {
    return t.loai === 'doan' ? '<span class="the-nhan the-nhan--doan">Tour đoàn</span>' : '<span class="the-nhan">Ghép đoàn</span>';
  }
  function nutZalo(cls, chu) { return '<button type="button" class="nut ' + (cls || 'nut--xanh') + '" data-lien-he="zalo">' + icon('chat') + '<span>' + (chu || 'Chat Zalo') + '</span></button>'; }
  function nutGoi(cls, chu) { return '<button type="button" class="nut ' + (cls || 'nut--dem') + '" data-lien-he="goi">' + icon('goi') + '<span>' + (chu || 'Gọi điện') + '</span></button>'; }
  function duongDan(ds) {
    return '<nav class="duong-dan" aria-label="Đường dẫn">' + ds.map(function (d, i) {
      var ngan = i ? ' ngan' : '';
      return d[1] ? '<a class="' + ngan + '" href="' + d[1] + '">' + e(d[0]) + '</a>' : '<span class="' + ngan + '" aria-current="page">' + e(d[0]) + '</span>';
    }).join('') + '</nav>';
  }
  function theTour(t) {
    return '<a class="the-tour" href="#/tour/' + t.id + '">' +
      anh(t.anh[0], t.ten) +
      '<div class="the-tour__than">' +
        '<div>' + nhanLoai(t) + '</div>' +
        '<h3>' + e(t.ten) + '</h3>' +
        saoDong(t) +
        '<div class="the-tour__dong">' + icon('gio') + '<span>' + e(t.thoi_gian) + '</span></div>' +
        '<div class="the-tour__dong">' + icon('ghim') + '<span>Đi từ ' + e(t.khoi_hanh) + '</span></div>' +
        '<div class="the-tour__chan"><span class="gia"><small>từ </small>' + tien(t.gia_tu) + '</span><small class="so">' + lichCon(t).length + ' ngày còn chỗ</small></div>' +
      '</div></a>';
  }
  function saoKs(n) {
    var s = '';
    for (var i = 0; i < n; i++) s += icon('sao');
    return '<span class="sao-ks" aria-label="' + n + ' sao"><b aria-hidden="true">' + n + ' sao</b>' + s + '</span>';
  }
  function giayPhepHtml() {
    return 'Giấy phép lữ hành quốc tế số ' + e(CT.giay_phep) + '. <a href="' + e(CT.tra_cuu) + '" target="_blank" rel="noopener">Tra cứu trên quanlyluhanh.vn</a>';
  }

  /* ---------- Menu, chân trang ---------- */
  function xoHtml(ma, vung) {
    var tab = vung.length > 1 ? '<div class="xo__mien" role="tablist" aria-label="Chọn vùng">' + vung.map(function (v, i) {
      return '<button type="button" role="tab" aria-selected="' + (i === 0) + '" data-xo="' + ma + '-' + i + '">' + e(v.ten) + '</button>';
    }).join('') + (ma === 'tour' ? '<a class="xo__tat-ca" href="#/tour">Xem tất cả tour' + icon('phai') + '</a>' : '') + '</div>' : '';
    var pane = vung.map(function (v, i) {
      return '<div class="xo__noi" data-xo-pane="' + ma + '-' + i + '"' + (i ? ' hidden' : '') + '><p class="xo__tieu">Điểm đến có tour đang mở bán</p>' +
        v.nhom.map(function (n) {
          return '<div class="xo__nhom"><strong>' + e(n[0]) + '</strong><ul>' + n[1].filter(function (s) { return TEN_DIEM[s]; }).map(function (s) {
            return '<li><a href="#/tour?diem=' + s + '">' + e(TEN_DIEM[s]) + '<span class="dem">(' + DEM_DIEM[s] + ')</span></a></li>';
          }).join('') + '</ul></div>';
        }).join('') + '</div>';
    }).join('');
    return '<div class="xo"' + (vung.length > 1 ? '' : ' style="grid-template-columns:1fr"') + '>' + tab + pane + '</div>';
  }
  var MENU = [
    ['Tour đoàn công ty', '#/doanh-nghiep', 'doanh-nghiep'],
    ['Tour', '#/tour', 'tour', VUNG.concat(VUNG_QT)],
    ['Điểm đến', '#/diem-den', 'diem-den'],
    ['Cẩm nang', '#/cam-nang', 'cam-nang'],
    ['Về Vạn An', '#/cau-chuyen', 'cau-chuyen']
  ];
  function veMenu() {
    $('#menu').innerHTML = MENU.map(function (m) {
      if (m[3]) {
        return '<div class="menu__muc"><a class="menu__link" data-menu="' + m[2] + '" href="' + m[1] + '">' + m[0] + icon('xuong') + '</a>' + xoHtml(m[2], m[3]) + '</div>';
      }
      return '<div class="menu__muc"><a class="menu__link" data-menu="' + m[2] + '" href="' + m[1] + '">' + m[0] + '</a></div>';
    }).join('');
    $('.dau__so').textContent = CT.hotline;
    $('.dau__goi').setAttribute('aria-label', 'Gọi ' + CT.hotline);
    var dt = '<div class="menu-dt__trong">' +
      '<a class="menu-dt__link" href="#/doanh-nghiep">Tour đoàn công ty' + icon('phai') + '</a>' +
      '<details><summary>Tour' + icon('xuong') + '</summary>' +
        '<p class="menu-dt__nhom">Trong nước</p><ul>' +
        VUNG.map(function (v) { return v.nhom.map(function (n) { return n[1].filter(function (s) { return TEN_DIEM[s]; }).map(function (s) { return '<li><a href="#/tour?diem=' + s + '">' + e(TEN_DIEM[s]) + '</a></li>'; }).join(''); }).join(''); }).join('') +
        '</ul><p class="menu-dt__nhom">Quốc tế</p><ul>' +
        VUNG_QT[0].nhom.map(function (n) { return n[1].map(function (s) { return '<li><a href="#/tour?diem=' + s + '">' + e(TEN_DIEM[s]) + '</a></li>'; }).join(''); }).join('') +
        '</ul><a class="menu-dt__tat-ca" href="#/tour">Xem tất cả tour' + icon('phai') + '</a>' +
      '</details>' +
      '<a class="menu-dt__link" href="#/diem-den">Điểm đến' + icon('phai') + '</a>' +
      '<a class="menu-dt__link" href="#/cam-nang">Cẩm nang' + icon('phai') + '</a>' +
      '<a class="menu-dt__link" href="#/cau-chuyen">Về Vạn An' + icon('phai') + '</a>' +
      '<div class="menu-dt__nut">' + nutChat('nut--xanh menu-dt__chat') + nutZalo('nut--vien') + nutGoi('nut--dem') + '</div>' +
      '</div>';
    $('#menu-dt').innerHTML = dt;
  }
  function veChan() {
    $('#chan').innerHTML =
      '<div class="chan__tren"><div class="khung">' +
        '<img src="../chung/logo.png" alt="Vạn An Travel" width="160" height="50">' +
        '<div class="chan__muc">' + icon('ghim') + '<span><b>Văn phòng giao dịch:</b> ' + e(CT.dia_chi) + '</span></div>' +
        '<div class="chan__muc">' + icon('goi') + '<a href="#/" data-lien-he="goi">' + e(CT.hotline) + '</a></div>' +
        '<div class="chan__muc">' + icon('thu') + '<a href="mailto:' + e(CT.email) + '">' + e(CT.email) + '</a></div>' +
      '</div></div>' +
      '<div class="chan__duoi"><div class="khung">' +
        '<div><h2>Công ty TNHH Du lịch Vạn An</h2>' +
          '<p>Thành lập tháng ' + e(CT.thanh_lap) + '. ' + e(CT.khau_hieu) + '.</p>' +
          '<div class="giay-phep">' + icon('khien') + '<p>' + giayPhepHtml() + '</p></div>' +
          '<p class="ban-quyen">© ' + NAM_THANH_LAP + '–' + NAM_NAY + ' Vạn An Travel. Bản thử, dữ liệu mẫu.</p>' +
        '</div>' +
        '<div><h2>Hoạt động</h2><ul>' +
          '<li><a href="#/cau-chuyen">Câu chuyện Vạn An</a></li>' +
          '<li><a href="#/doanh-nghiep">Tour đoàn doanh nghiệp</a></li>' +
          '<li><a href="#/diem-den">Điểm đến</a></li>' +
          '<li><a href="#/khach-san">Danh sách khách sạn</a></li>' +
          '<li><a href="#/cam-nang">Cẩm nang du lịch</a></li>' +
          '<li><a href="#/doan-da-di">Đoàn đã đi, đánh giá</a></li>' +
        '</ul></div>' +
        '<div><h2>Hỏi nhanh</h2><ul>' +
          '<li><a href="#/bao-gia">Xin báo giá đoàn</a></li>' +
          '<li><a href="#/tour">Lịch khởi hành tour</a></li>' +
          '<li><a href="#/" data-chat aria-controls="chat">Chat trực tuyến</a></li>' +
          '<li><a href="#/" data-lien-he="zalo">Chat Zalo hotline</a></li>' +
          '<li><a href="#/" data-lien-he="goi">Gọi ' + e(CT.hotline) + '</a></li>' +
        '</ul></div>' +
      '</div></div>';
  }

  /* ---------- Trang chủ ---------- */
  /* Bản đồ Việt Nam vẽ tay cho trang chủ. Đường viền và phép chiếu lấy theo bản 2, màu và nhịp theo bản 4. */
  var VIEN_VN = [[102.14, 22.4], [102.48, 22.78], [102.95, 22.47], [103.33, 22.8], [103.97, 22.51], [104.36, 22.7], [104.8, 22.82],
    [105.32, 23.36], [105.85, 22.95], [106.3, 22.9], [106.7, 22.62], [106.58, 22.32], [106.72, 22.0], [107.35, 21.65], [107.97, 21.52],
    [107.45, 21.27], [107.1, 20.98], [106.8, 20.72], [106.62, 20.45], [106.2, 20.0], [105.92, 19.75], [105.78, 19.3], [105.68, 18.85],
    [106.05, 18.4], [106.4, 17.95], [106.62, 17.47], [107.1, 16.95], [107.6, 16.52], [108.22, 16.08], [108.6, 15.55], [108.88, 15.1],
    [109.08, 14.4], [109.22, 13.77], [109.3, 13.05], [109.2, 12.25], [109.18, 11.8], [108.98, 11.42], [108.55, 11.12], [108.1, 10.93],
    [107.55, 10.62], [107.08, 10.35], [106.75, 10.2], [106.55, 9.8], [106.25, 9.45], [105.85, 9.18], [105.35, 8.82], [104.75, 8.6],
    [104.8, 9.1], [104.9, 9.6], [105.05, 10.0], [104.75, 10.2], [104.48, 10.4], [104.92, 10.55], [105.1, 10.95], [105.85, 10.88],
    [106.15, 11.4], [106.2, 11.75], [106.75, 12.05], [107.25, 12.25], [107.55, 12.6], [107.48, 13.4], [107.62, 14.1], [107.52, 14.7],
    [107.7, 15.3], [107.38, 15.8], [107.15, 16.25], [106.62, 16.5], [106.5, 16.95], [106.05, 17.4], [105.6, 17.95], [105.15, 18.3],
    [104.75, 18.75], [104.05, 19.15], [104.45, 19.55], [104.1, 19.85], [104.55, 20.3], [104.38, 20.6], [103.7, 20.7], [103.2, 20.85],
    [102.95, 21.25], [102.62, 21.7], [102.1, 22.0]];
  /* kinh độ, vĩ độ theo slug điểm đến */
  var TOA_DO = {
    'ha-noi': [105.85, 21.03], 'sam-son': [105.9, 19.73], 'hai-tien': [105.98, 19.98], 'cua-lo': [105.72, 18.82], 'thien-cam': [106.1, 18.25],
    'pu-luong': [105.1, 20.47], 'ninh-binh': [105.97, 20.25], 'hoa-binh': [105.34, 20.81], 'quang-ninh': [106.6, 21.05],
    'ha-long': [107.08, 20.95], 'cat-ba': [107.05, 20.73], 'co-to': [107.77, 20.98], 'sapa': [103.84, 22.34], 'ha-giang': [104.98, 22.82],
    'moc-chau': [104.65, 20.85], 'da-nang': [108.22, 16.07], 'quy-nhon': [109.22, 13.77], 'phu-quoc': [103.96, 10.23],
    'con-dao': [106.6, 8.69], 'da-lat': [108.44, 11.94]
  };
  var SAN_NHA = ['sam-son', 'hai-tien', 'cua-lo', 'thien-cam', 'pu-luong'];
  var NHAN_BD = { 'sapa': -1, 'ha-giang': 1, 'ha-long': 1, 'sam-son': 1, 'cua-lo': 1, 'da-nang': 1, 'quy-nhon': 1, 'da-lat': 1, 'phu-quoc': -1, 'con-dao': 1, 'moc-chau': -1, 'ninh-binh': -1 };
  function chieuBd(p) { return [Math.round(((p[0] - 102) * 34 + 16) * 10) / 10, Math.round(((23.6 - p[1]) * 34 * 1.03 + 14) * 10) / 10]; }
  function duongMemBd(ds) {
    var p = ds.map(chieuBd), n = p.length, d = 'M' + p[0][0] + ' ' + p[0][1];
    for (var i = 0; i < n; i++) {
      var p0 = p[(i - 1 + n) % n], p1 = p[i], p2 = p[(i + 1) % n], p3 = p[(i + 2) % n];
      d += 'C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0] + ' ' + p2[1];
    }
    return d + 'Z';
  }
  function giaSlug(s) {
    var ds = TOUR.filter(function (t) { return t.diem_den_slug === s; });
    return ds.length ? Math.min.apply(null, ds.map(function (t) { return t.gia_tu; })) : 0;
  }
  function denSlug(s) { return DIEM_ID[s] ? '#/diem-den/' + s : '#/tour?diem=' + s; }
  function banDoTay(dau) {
    var hn = chieuBd(TOA_DO['ha-noi']);
    var cac = Object.keys(TOA_DO).filter(function (s) { return s !== 'ha-noi' && TEN_DIEM[s]; });
    var s = '<svg class="bd-tay__svg" viewBox="0 0 470 580" role="img" aria-labelledby="bd-tay-ten">' +
      '<title id="bd-tay-ten">Bản đồ Việt Nam vẽ tay. Mỗi chấm là một điểm đến Vạn An có tour, đường chấm nối từ Hà Nội.</title>' +
      '<defs><filter id="bd-net-tay" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7"/>' +
      '<feDisplacementMap in="SourceGraphic" scale="3"/></filter><mask id="bd-mat" maskUnits="userSpaceOnUse" x="0" y="0" width="470" height="580">';
    var duong = '';
    cac.filter(function (sl) { return SAN_NHA.indexOf(sl) >= 0; }).forEach(function (sl, i) {
      var b = chieuBd(TOA_DO[sl]);
      var dx = b[0] - hn[0], dy = b[1] - hn[1], dai = Math.sqrt(dx * dx + dy * dy) || 1;
      var lech = Math.min(18, dai * 0.25) * (i % 2 ? 1 : -1);
      var c = [(hn[0] + b[0]) / 2 - dy / dai * lech, (hn[1] + b[1]) / 2 + dx / dai * lech];
      var d = 'M' + hn[0] + ' ' + hn[1] + 'Q' + c[0].toFixed(1) + ' ' + c[1].toFixed(1) + ' ' + b[0] + ' ' + b[1];
      s += '<path class="bd-tay__mat" pathLength="1" style="--tre:' + (i * 120) + 'ms" d="' + d + '"/>';
      duong += '<path class="bd-tay__duong' + (SAN_NHA.indexOf(sl) >= 0 ? ' bd-tay__duong--nha' : '') + '" d="' + d + '"/>';
    });
    s += '</mask></defs>';
    [20, 15, 10].forEach(function (vd) {
      var y = chieuBd([102, vd])[1];
      s += '<line class="bd-tay__vd" x1="0" x2="470" y1="' + y + '" y2="' + y + '"/><text aria-hidden="true" class="bd-tay__so" x="466" y="' + (y - 6) + '" text-anchor="end">' + vd + '°B</text>';
    });
    s += '<path class="bd-tay__dat" filter="url(#bd-net-tay)" d="' + duongMemBd(VIEN_VN) + '"/>';
    [[103.96, 10.23, 9, 4, -20], [106.6, 8.69, 3, 2, 0], [107.05, 20.78, 3, 2, 0], [107.77, 20.98, 2.5, 1.6, 0]].forEach(function (d) {
      var p = chieuBd(d);
      s += '<ellipse class="bd-tay__dat" cx="' + p[0] + '" cy="' + p[1] + '" rx="' + d[2] + '" ry="' + d[3] + '" transform="rotate(' + d[4] + ' ' + p[0] + ' ' + p[1] + ')"/>';
    });
    [[111.2, 16.8], [111.6, 16.5], [112.0, 16.6], [111.8, 16.2], [112.3, 16.0], [113.6, 10.6], [114.2, 10.2], [114.4, 9.7], [113.9, 9.4], [114.8, 9.0], [115.0, 10.0]]
      .forEach(function (d) { var p = chieuBd(d); s += '<circle class="bd-tay__dao" cx="' + p[0] + '" cy="' + p[1] + '" r="2"/>'; });
    var hs = chieuBd([110.8, 17.35]), ts = chieuBd([112.4, 11.25]), bd = chieuBd([110.3, 14.2]);
    s += '<text aria-hidden="true" class="bd-tay__ghi bd-tay__ghi--nhat" x="' + hs[0] + '" y="' + hs[1] + '">Q.đ. Hoàng Sa</text>' +
      '<text aria-hidden="true" class="bd-tay__ghi bd-tay__ghi--nhat" x="' + ts[0] + '" y="' + ts[1] + '">Q.đ. Trường Sa</text>' +
      '<text aria-hidden="true" class="bd-tay__bien" x="' + bd[0] + '" y="' + bd[1] + '">Biển Đông</text>';
    s += '<g mask="url(#bd-mat)">' + duong + '</g>';
    /* Vòng bút dạ quanh cụm Bắc Trung Bộ, mũi tên và ghi chú viết tay */
    var tam = chieuBd([105.65, 19.32]);
    s += '<ellipse class="bd-tay__vong" filter="url(#bd-net-tay)" cx="' + tam[0] + '" cy="' + tam[1] + '" rx="32" ry="54" transform="rotate(-24 ' + tam[0] + ' ' + tam[1] + ')"/>' +
      '<path class="bd-tay__mui" d="M262 182 C 232 170, 206 168, 182 176"/><path class="bd-tay__mui" d="M190 168 L 181 176 L 192 182"/>' +
      '<text aria-hidden="true" class="bd-tay__ghi" x="270" y="180">sân nhà của Vạn An</text>' +
      '<text aria-hidden="true" class="bd-tay__ghi bd-tay__ghi--phu" x="270" y="202">xe đi trong ngày, 5 điểm biển và núi</text>' +
      '<path class="bd-tay__mui" d="M70 236 C 70 200, 100 150, 138 112"/><path class="bd-tay__mui" d="M127 114 L 138 111 L 136 122"/>' +
      '<text aria-hidden="true" class="bd-tay__ghi" x="8" y="258">mọi đoàn</text>' +
      '<text aria-hidden="true" class="bd-tay__ghi" x="8" y="280">đi từ Hà Nội</text>';
    cac.forEach(function (sl) {
      var p = chieuBd(TOA_DO[sl]), nha = SAN_NHA.indexOf(sl) >= 0;
      /* Chấm chỉ cho chuột: nhỏ và sát nhau, không làm được vùng bấm 44px. Lối chính cho bàn phím và điện thoại là danh sách bên cạnh. */
      s += '<g class="bd-tay__cham' + (nha ? ' bd-tay__cham--nha' : '') + '" data-den="' + denSlug(sl) + '" data-cham="' + sl + '">' +
        '<circle class="bd-tay__vung" cx="' + p[0] + '" cy="' + p[1] + '" r="11"/><circle class="bd-tay__nut" cx="' + p[0] + '" cy="' + p[1] + '" r="' + (nha ? 5.6 : 4.6) + '"/>' +
        '<title>' + e(TEN_DIEM[sl]) + '</title></g>';
    });
    s += '<g aria-hidden="true"><circle class="bd-tay__hn-vien" cx="' + hn[0] + '" cy="' + hn[1] + '" r="9.5"/><circle class="bd-tay__hn" cx="' + hn[0] + '" cy="' + hn[1] + '" r="5"/></g>' +
      '<text aria-hidden="true" class="bd-tay__nhan bd-tay__nhan--hn" x="' + (hn[0] - 12) + '" y="' + (hn[1] - 10) + '" text-anchor="end">Hà Nội</text>';
    Object.keys(NHAN_BD).forEach(function (sl) {
      if (!TEN_DIEM[sl]) return;
      var p = chieuBd(TOA_DO[sl]), trai = NHAN_BD[sl] < 0;
      s += '<text aria-hidden="true" class="bd-tay__nhan" x="' + (p[0] + (trai ? -10 : 10)) + '" y="' + (p[1] + 4) + '" text-anchor="' + (trai ? 'end' : 'start') + '">' + e(TEN_DIEM[sl]) + '</text>';
    });
    s += '</svg>';
    /* Bản ở màn đầu: id riêng để không trùng với bản đồ ở khối bên dưới, class riêng để bộ xử lý bản đồ dưới không bắt nhầm */
    if (dau) s = s.replace('class="bd-tay__svg"', 'class="dau-ban-do__svg"').replace(/bd-net-tay/g, 'bd-net-dau').replace(/bd-mat/g, 'bd-mat-dau').replace(/bd-tay-ten/g, 'bd-tay-ten-dau');
    return s;
  }
  /* Chữ viết tay chỉ dùng ở trang chủ: nạp một lần khi cần */
  function napChuTay() {
    if (document.getElementById('chu-tay')) return;
    var l = document.createElement('link');
    l.id = 'chu-tay'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap&subset=vietnamese';
    document.head.appendChild(l);
  }
  var TU_BO = ['cong', 'ty', 'cp', 'tnhh', 'group', 'tong', 'mau'];
  function danhGiaCuaDoan(x) {
    var tu = khongDau(x.ten_doanh_nghiep).split(/[^a-z0-9]+/).filter(function (w) { return w && TU_BO.indexOf(w) < 0; });
    return DANH_GIA.filter(function (d) {
      var vai = khongDau(d.vai).split(/[^a-z0-9]+/);
      return d.khach_doan && tu.every(function (w) { return vai.indexOf(w) >= 0; });
    })[0];
  }
  /* Hồ sơ một đoàn mẫu cho khối Đoàn đã đi: lời trích, người nói, nơi đi, tháng, ảnh */
  function hoSoDoan(x) {
    var dg = danhGiaCuaDoan(x);
    var loi = dg ? dg.noi_dung : x.ket_qua;
    /* Nơi đi lấy theo lời người phụ trách nếu lời có nhắc tên nơi đi, để nhãn và lời không ghi hai nơi khác nhau */
    var slug = Object.keys(TEN_DIEM).filter(function (s) { return loi.indexOf(TEN_DIEM[s]) >= 0; })[0] || x.diem_den_slug;
    var noiDi = DIEM_ID[slug] ? DIEM_ID[slug].ten : (TEN_DIEM[slug] || '');
    /* Lời ngắn: giữ nguyên các câu đầu, dừng trước khi quá 150 chữ cái; không viết lại câu */
    var ngan = '';
    (loi.match(/[^.!?]+[.!?]*/g) || [loi]).map(function (c) { return c.trim(); }).some(function (c) { if (ngan && (ngan + ' ' + c).length > 150) return true; ngan = ngan ? ngan + ' ' + c : c; return false; });
    var thang = (x.thoi_gian.match(/tháng\s*([\d\/]+)/) || [])[1];
    return Object.assign({}, x, {
      loi: ngan, slug: slug, noiDi: noiDi, thang: thang ? 'Tháng ' + thang : '',
      nguoi: dg ? dg.ten : 'Người phụ trách đoàn', vai: dg ? dg.vai : x.ten_doanh_nghiep,
      anh: ANH_DOAN_MAU[x.chuyen_de_id] || x.anh, alt: 'Đoàn ' + x.ten_doanh_nghiep + (noiDi ? ' tại ' + noiDi : '')
    });
  }
  function baoGiaDoan(x) { return '#/bao-gia' + (x.slug ? '?diem=' + x.slug : ''); }
  /* Dải tối dưới đáy ảnh: nhãn số khách · nơi đi · tháng, lời trích, người nói; ô lớn có thêm nút báo giá */
  function daiDoan(x, coNut) {
    return '<div class="doan-dai-toi"><ul class="doan-dai-toi__nhan"><li><b class="so">' + x.so_khach + '</b> khách</li>' + (x.noiDi ? '<li>' + e(x.noiDi) + '</li>' : '') + (x.thang ? '<li>' + e(x.thang) + '</li>' : '') + '</ul>' +
      '<blockquote>“' + e(x.loi) + '”</blockquote>' +
      '<p class="doan-dai-toi__ai"><strong>' + e(x.nguoi) + '</strong><span>' + e(x.vai) + '</span></p>' +
      (coNut ? '<a class="nut nut--cam" href="' + baoGiaDoan(x) + '">Xin báo giá đoàn tương tự</a>' : '') + '</div>';
  }
  function tenNgan(t) { return t.replace(/^Công ty (CP|TNHH) /, ''); }
  /* Ảnh đoàn đông người trong kho ảnh site cũ, gán cho đoàn mẫu theo loại chương trình. Đoàn khen thưởng Nhật chưa có ảnh đoàn nên giữ ảnh cảnh. */
  var ANH_DOAN_MAU = {
    'cong-doan': UP + 'tour/team/dsc3799.jpg',
    'hoi-nghi': UP + 'khach-hang/2020-cat-ba-bac-hai/2020-cat-ba-bac-hai-2.jpg',
    'teambuilding': UP + 'tour/team/tl-l0385.jpg',
    'su-kien': UP + 'khach-hang/2020-cat-ba-bac-hai/2020-cat-ba-bac-hai-4.jpg',
    'gala-dinner': UP + 'tour/team/img-2472.jpg'
  };
  /* Khớp gợi ý từ đầu mỗi từ: "ha" ra Hà Giang, không ra Mộc Châu */
  function khopDauTu(ten, go) { return ('-' + khongDau(ten)).indexOf('-' + go) >= 0; }

  /* Ô tìm gọn dùng chung cho màn đầu trang chủ và dải tìm ở đầu trang: gợi ý điểm đến và tour khi gõ, đi bằng phím mũi tên */
  /* chon(m, chu): tuỳ chọn, thay việc chuyển trang khi chọn gợi ý hoặc bấm Tìm (m là gợi ý, null khi gõ rồi bấm Tìm) */
  function ganTim(oTim, dsGy, form, chon) {
    var gyChon = -1, gyMuc = [];
    if (window.matchMedia('(max-width: 480px)').matches) oTim.placeholder = 'Bạn muốn đi đâu?';
    function dongGy() { dsGy.hidden = true; oTim.setAttribute('aria-expanded', 'false'); oTim.removeAttribute('aria-activedescendant'); gyChon = -1; }
    function veGy() {
      var go = khongDau(oTim.value.trim());
      if (!go) { dongGy(); return; }
      var diem = Object.keys(TEN_DIEM).filter(function (s) { return khopDauTu(TEN_DIEM[s], go); })
        .sort(function (a, b) { return THU_TU_DIEM.indexOf(a) - THU_TU_DIEM.indexOf(b); }).slice(0, 5)
        .map(function (s) { return { slug: s, ten: TEN_DIEM[s], phu: DEM_DIEM[s] + ' tour · từ ' + tien(giaSlug(s)), toi: '#/tour?diem=' + s, loai: 'ghim' }; });
      var tour = go.length < 3 ? [] : TOUR.filter(function (t) { return khopDauTu(t.ten, go); }).slice(0, 3)
        .map(function (t) { return { ten: t.ten, phu: t.thoi_gian + ' · từ ' + tien(t.gia_tu), toi: '#/tour/' + t.id, loai: 'gio' }; });
      gyMuc = diem.concat(tour);
      /* Chia hai nhóm có tiêu đề: Điểm đến (mở danh sách tour của điểm) và Tour (mở trang tour) */
      dsGy.innerHTML = gyMuc.length ? gyMuc.map(function (m, i) {
        var tieu = (i === 0 || gyMuc[i - 1].loai !== m.loai) ? '<li class="tim-gon__nhom" role="presentation">' + (m.loai === 'ghim' ? 'Điểm đến' : 'Tour') + '</li>' : '';
        return tieu + '<li role="option" id="' + dsGy.id + '-' + i + '" aria-selected="false" data-gy="' + i + '">' + icon(m.loai) + '<span><strong>' + e(m.ten) + '</strong><small>' + e(m.phu) + '</small></span></li>';
      }).join('') : '<li class="tim-gon__rong" role="option" aria-disabled="true">Chưa có tour đúng tên này. Bấm Tìm tour để xem tất cả.</li>';
      dsGy.hidden = false; oTim.setAttribute('aria-expanded', 'true'); gyChon = -1;
    }
    function danhDau(i) {
      $$('[data-gy]', dsGy).forEach(function (li, k) { li.setAttribute('aria-selected', String(k === i)); });
      gyChon = i;
      if (i >= 0) { oTim.setAttribute('aria-activedescendant', dsGy.id + '-' + i); $('#' + dsGy.id + '-' + i).scrollIntoView({ block: 'nearest' }); } else oTim.removeAttribute('aria-activedescendant');
    }
    function diToi(m) { dongGy(); if (chon && m.loai === 'ghim') chon(m, oTim.value); else location.hash = m.toi; }
    oTim.addEventListener('input', veGy);
    oTim.addEventListener('keydown', function (ev) {
      if (dsGy.hidden || !gyMuc.length) return;
      if (ev.key === 'ArrowDown') { ev.preventDefault(); danhDau((gyChon + 1) % gyMuc.length); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); danhDau(gyChon <= 0 ? gyMuc.length - 1 : gyChon - 1); }
      else if (ev.key === 'Escape') { ev.preventDefault(); dongGy(); }
      else if (ev.key === 'Enter' && gyChon >= 0) { ev.preventDefault(); diToi(gyMuc[gyChon]); }
    });
    oTim.addEventListener('blur', function () { setTimeout(dongGy, 150); });
    dsGy.addEventListener('mousedown', function (ev) {
      var li = ev.target.closest('[data-gy]');
      if (!li) return;
      ev.preventDefault();
      diToi(gyMuc[+li.dataset.gy]);
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var go = khongDau(oTim.value.trim());
      var slug = go && Object.keys(TEN_DIEM).filter(function (s) { return khongDau(TEN_DIEM[s]).indexOf(go) >= 0 || go.indexOf(khongDau(TEN_DIEM[s])) >= 0; })[0];
      dongGy();
      if (chon) chon(slug ? { slug: slug } : null, oTim.value.trim());
      else location.hash = '#/tour' + (slug ? '?diem=' + slug : '');
    });
  }

  /* Phần chữ màn đầu trang chủ: dùng chung cho trang chủ cũ và phương án Hồ sơ năng lực */
  function dauChuTrangChu() {
    return '<div class="dau-trang__chu">' +
        '<p class="chu-tay dau-trang__nhan">Mười năm, một chữ tận tâm</p>' +
        '<h1>Chúng tôi <em class="dau-trang__nhan-manh">thấu hiểu</em> điều Quý khách <span class="giu-dong">mong đợi</span> ở mỗi chuyến đi</h1>' +
        '<p class="dau-trang__phu">Mười năm đưa các đoàn doanh nghiệp đi khắp mọi miền, Vạn An lắng nghe thấu đáo từng mong muốn của đoàn.</p>' +
        '<p class="dau-trang__goi">Để lại vài thông tin về đoàn, Vạn An sẽ gọi lại tư vấn trong 2 giờ làm việc.</p>' +
        '<div class="dau-trang__nut"><a class="nut nut--cam" href="#/bao-gia">Xin báo giá đoàn</a><button type="button" class="nut nut--vien" data-toi="lich">Xem lịch khởi hành</button></div>' +
        '<form class="tim-gon" id="tim-form" role="search" novalidate>' +
          '<label class="an" for="tim-diem">Tìm tour theo điểm đến</label>' +
          '<div class="tim-gon__o">' + icon('tim') +
            '<input class="tim-gon__nhap" id="tim-diem" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="tim-goi-y" autocomplete="off" placeholder="Bạn muốn đi đâu? Sầm Sơn, Hạ Long">' +
            '<ul class="tim-gon__goi-y" id="tim-goi-y" role="listbox" aria-label="Gợi ý điểm đến và tour" hidden></ul>' +
          '</div>' +
          '<button class="nut nut--cam" type="submit">Tìm tour</button>' +
        '</form>' +
      '</div>';
  }

  /* Huy hiệu vòng nguyệt quế "10 năm": dùng chung cho dải uy tín của trang chủ cũ và phương án Hồ sơ năng lực */
  function huyHieuNam() {
    var SL = CT.so_lieu;
    /* Huy hiệu vòng nguyệt quế: mỗi nhánh 9 lá xếp theo cung tròn, nhánh phải lật gương nhánh trái */
    var la = '';
    for (var k = 0; k < 9; k++) {
      var gocLa = (96 + k * 16.5) * Math.PI / 180, lx = 60 + 46 * Math.cos(gocLa), ly = 60 + 46 * Math.sin(gocLa), rot = (gocLa * 180 / Math.PI) + 90 + 28;
      la += '<ellipse cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" rx="10" ry="4.2" transform="rotate(' + rot.toFixed(1) + ' ' + lx.toFixed(1) + ' ' + ly.toFixed(1) + ')"/>';
    }
    var nguyetQue = '<svg class="uy-tin__huy-hieu" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><g class="nq">' + la + '</g><g class="nq" transform="translate(120 0) scale(-1 1)">' + la + '</g>' +
      '<text x="60" y="73" text-anchor="middle" class="nq-so">' + e(SL[0].so) + '</text><text x="60" y="90" text-anchor="middle" class="nq-nam">' + e(SL[0].don_vi.toUpperCase()) + '</text></svg>';
    return nguyetQue;
  }

  function trangChu() {
    napChuTay();
    /* Đoàn đã đi: lưới ảnh khảm. Mỗi đoàn lấy lời người phụ trách trong đánh giá khách đoàn; đoàn chưa có đánh giá dùng kết quả chuyến đi trong dữ liệu đoàn. */
    var DOAN = DN.doan_mau.map(hoSoDoan);
    var theDt = DOAN.map(function (x, i) {
      return '<li class="doan-the__o" data-doan-the="' + i + '" aria-roledescription="thẻ" aria-label="' + (i + 1) + ' trên ' + DOAN.length + ': ' + e(x.ten_doanh_nghiep) + '">' +
        '<img src="' + e(x.anh) + '" alt="' + e(x.alt) + '" loading="lazy">' + daiDoan(x, false) + '</li>';
    }).join('');

    /* Hàng chip điểm đến Bắc Trung Bộ dưới tiêu đề khối tour trong nước */
    var nhaChip = SAN_NHA.filter(function (s) { return TEN_DIEM[s]; }).map(function (s) {
      return '<li><a class="chip chip--diem" href="' + denSlug(s) + '">' + e(TEN_DIEM[s]) + '<small>từ ' + tien(giaSlug(s)) + '</small></a></li>';
    }).join('');
    var trongNuoc = TOUR.filter(function (t) { return !t.nuoc_ngoai; }).sort(function (a, b) { return THU_TU_DIEM.indexOf(a.diem_den_slug) - THU_TU_DIEM.indexOf(b.diem_den_slug); }).slice(0, 10);
    var qtLon = TOUR_ID['tour-kham-pha-nhat-ban-mua-thu-2019-ha-noi-osaka-nara-kyoto-mt-fuji-tokyo-6-ngay-5-dem-bay-vietjet'];
    var qtNho = ['tour-ha-noi-han-quoc-mua-thu-vang-bay-7c', 'tour-ha-noi-singapore-4-ngay-3-dem-hang-khong-vietjet-air', 'ha-noi-bangkok-pattaya-ha-noi-5-ngay-4-dem'].map(function (id) { return TOUR_ID[id]; });

    var cnLon = CAM_NANG[0];
    var cnDs = CAM_NANG.slice(1, 5).map(function (c) {
      return '<li><a href="#/cam-nang/' + c.id + '">' + anh(c.anh, c.tieu_de) + '<span><span class="meta"><span>' + e(c.chuyen_muc) + '</span><span>' + c.phut_doc + ' phút đọc</span></span><strong>' + e(c.tieu_de) + '</strong></span></a></li>';
    }).join('');

    /* Dải uy tín: số lấy từ VA.cong_ty.so_lieu (10 năm, đoàn, khách) và giấy phép lữ hành quốc tế */
    var SL = CT.so_lieu;
    var uyTin = [
      { so: SL[1].so, don_vi: SL[1].don_vi, nhan: SL[1].nhan, hinh: '<path d="M4 20V8l8-4 8 4v12M9 20v-5h6v5M9 10h.01M12 10h.01M15 10h.01M9 13h.01M12 13h.01M15 13h.01"/>' },
      { so: SL[2].so, don_vi: SL[2].don_vi, nhan: SL[2].nhan, hinh: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14a6.5 6.5 0 0 1 3 6"/>' }
    ].map(function (x) {
      return '<li class="uy-tin__o"><span class="uy-tin__tron"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + x.hinh + '</svg></span>' +
        '<span class="uy-tin__chu"><strong class="so">' + e(x.so) + ' ' + e(x.don_vi) + '</strong><span>' + e(x.nhan) + '</span></span></li>';
    }).join('') +
      '<li class="uy-tin__o"><span class="uy-tin__tron"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg></span>' +
        '<span class="uy-tin__chu"><strong>Giấy phép lữ hành quốc tế</strong><span>Số ' + e(CT.giay_phep) + ' · <a href="' + e(CT.tra_cuu) + '" target="_blank" rel="noopener">Tra cứu</a></span></span></li>';
    var nguyetQue = huyHieuNam();

    /* Banner chương trình theo mùa: ảnh có sẵn trong dữ liệu phủ kín khung, lớp phủ màu theo chùm, chữ là HTML. Giá chỉ lấy từ dữ liệu; không có số thì bỏ nhãn giá. */
    var cdId = {};
    DN.chuyen_de.forEach(function (c) { cdId[c.id] = c; });
    function giaCd(id) { var g = (cdId[id] || {}).gia_tham_khao || ''; return /\d/.test(g) ? g.replace(/^Từ\s*/i, '').replace(/\/khách$/, '') : ''; }
    /* Giá tour viết cùng kiểu với giá tham khảo của chương trình doanh nghiệp: 1.650.000 thành "1,65 triệu" */
    function giaGon(n) { return n >= 1e6 ? String(+(n / 1e6).toFixed(2)).replace('.', ',') + ' triệu' : Math.round(n / 1e3) + ' nghìn'; }
    var tResort = TOUR_ID['ha-noi-ba-khan-village-2-ngay-1-dem'];
    var giaQt = Math.min.apply(null, TOUR.filter(function (t) { return t.nuoc_ngoai; }).map(function (t) { return t.gia_tu; }));
    var poster = [
      { mau: 'he', ngan: 'Teambuilding hè', mua: 'Mùa hè', ten: 'Du lịch Teambuilding hè', gia: giaCd('teambuilding'), anh: ANH_DOAN_MAU.teambuilding, toi: '#/doanh-nghiep?cd=teambuilding', nut: 'Xem teambuilding' },
      { mau: 'resort', ngan: 'Resort gần Hà Nội', mua: 'Cuối tuần', ten: 'Điểm resort gần Hà Nội', gia: giaGon(tResort.gia_tu), anh: tResort.anh[0], toi: '#/tour/' + tResort.id, nut: 'Xem tour resort' },
      { mau: 'qt', ngan: 'Nước ngoài', mua: 'Thu, đông', ten: 'Tour nước ngoài chọn lọc', gia: giaGon(giaQt), anh: DV_ANH['khen-thuong'], toi: '#/tour?loai=quoc-te', nut: 'Xem tour nước ngoài' },
      { mau: 'cuoi-nam', ngan: 'Sự kiện cuối năm', mua: 'Cuối năm', ten: 'Gói tổ chức sự kiện cuối năm', gia: giaCd('gala-dinner'), anh: ANH_DOAN_MAU['gala-dinner'], toi: '#/doanh-nghiep?cd=gala-dinner', nut: 'Xem gói tiệc cuối năm' }
    ];
    var dsMua = poster;
    poster = dsMua.map(function (b, i) {
      return '<li class="banner banner--' + b.mau + '" id="mua-' + i + '" role="group" aria-roledescription="trang chiếu" aria-label="' + (i + 1) + ' trên ' + dsMua.length + ': ' + e(b.ngan) + '">' +
        '<img class="banner__anh" src="' + e(b.anh) + '" alt="" loading="lazy">' +
        '<div class="banner__chu"><p class="banner__nhan">' + e(b.mua) + '</p>' +
          '<h3 class="banner__ten">' + e(b.ten) + '</h3>' +
          '<a class="banner__nut" href="' + b.toi + '" aria-label="Xem ngay: ' + e(b.ten) + '">Xem ngay' + icon('phai') + '</a></div>' +
        (b.gia ? '<p class="banner__gia"><small>Giá từ</small><strong class="so">' + e(b.gia) + '</strong><small>/khách</small></p>' : '') + '</li>';
    }).join('');

    var dauPhai = '<div class="dau-ban-do">' + banDoTay(true) + '<p class="chu-tay dau-ban-do__ghi">mỗi chấm là một nơi Vạn An có tour, bấm để xem</p></div>';

    main.innerHTML =
      '<section class="dau-trang" aria-label="Giới thiệu Vạn An Travel"><div class="khung dau-trang__luoi">' +
        dauChuTrangChu() +
        dauPhai +
      '</div></section>' +

      '<section class="uy-tin" aria-label="Vạn An Travel trong con số"><div class="khung">' +
        '<ul class="uy-tin__luoi">' +
          '<li class="uy-tin__o uy-tin__o--10">' + nguyetQue + '<span class="uy-tin__chu"><strong>' + e(SL[0].so) + ' ' + e(SL[0].don_vi) + ' kinh nghiệm</strong></span></li>' +
          uyTin +
        '</ul>' +
        '<p class="uy-tin__ghi"><span class="nhan-mau">số liệu mẫu</span></p>' +
      '</div></section>' +

      '<section class="khoi theo-mua" aria-labelledby="h-theo-mua"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-theo-mua">Chương trình theo mùa</h2><p>Bốn chùm chương trình đoàn hay chọn trong năm.</p></div>' +
          '<div class="mua-dau"><a class="lien-ket" href="#/tour">Xem thêm' + icon('phai') + '</a>' +
            '<div class="cuon__nut"><button type="button" class="nut-tron" data-mua-di="-1" aria-label="Chương trình trước" aria-controls="mua-ray">' + icon('trai') + '</button><button type="button" class="nut-tron" data-mua-di="1" aria-label="Chương trình sau" aria-controls="mua-ray">' + icon('phai') + '</button></div></div></div>' +
        '<div class="mua-truot" role="region" aria-roledescription="băng chuyền" aria-label="Chương trình theo mùa">' +
          '<ul class="mua-truot__ray" id="mua-ray" tabindex="0" aria-label="Chương trình theo mùa, trượt ngang">' + poster + '</ul>' +
        '</div>' +
        '<div class="tim-doan"><div class="tim-doan__chu"><h3>Chưa biết đi đâu?</h3><p>Cho Vạn An biết số khách, ngân sách, thời gian… Vạn An gợi ý điểm đến và chương trình hợp với đoàn.</p></div>' +
          '<a class="nut nut--cam tim-doan__nut" href="#/bao-gia">Gửi yêu cầu của đoàn' + icon('phai') + '</a></div>' +
      '</div></section>' +

      '<section class="khoi doan-khoi" aria-labelledby="h-da-di"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-da-di">Đoàn đã đi cùng Vạn An</h2><p>Ảnh chuyến đi và lời người phụ trách của từng đoàn.<span class="doan-khoi__goi-y"> Bấm ảnh nhỏ để xem đoàn khác.</span> <span class="nhan-mau nhan-mau--toi">tên, ảnh mẫu</span></p></div></div>' +
        '<div class="kham" id="kham"></div>' +
        '<div class="doan-the">' +
          '<ul class="doan-the__ray" id="doan-the" tabindex="0" aria-label="Các đoàn đã đi, trượt ngang">' + theDt + '</ul>' +
          '<div class="doan-the__duoi"><span class="doan-the__dem so" id="doan-dem" aria-live="polite">1 / ' + DOAN.length + '</span>' +
            '<a class="nut nut--cam" id="doan-bao-gia" href="' + baoGiaDoan(DOAN[0]) + '">Xin báo giá đoàn tương tự</a></div>' +
        '</div>' +
        '<div class="doan-so">' +
          /* Hàng logo khách: logo mẫu là tên công ty viết chữ trắng, thay bằng file logo thật khi khách đồng ý đăng */
          '<div class="doan-logo"><p class="doan-logo__tieu">Doanh nghiệp đã chọn Vạn An <span class="nhan-mau nhan-mau--toi">logo mẫu</span></p>' +
            '<ul class="doan-logo__hang">' + DOAN.map(function (x) {
              return '<li><span class="doan-logo__o"><b>' + e(x.ten_doanh_nghiep.split(' ').map(function (t) { return t[0]; }).join('').slice(0, 3).toUpperCase()) + '</b>' + e(x.ten_doanh_nghiep.replace(/^Công ty (CP|TNHH)\s*/, '')) + '</span></li>';
            }).join('') + '</ul></div>' +
          '<div class="doan-so__lk"><a class="lien-ket" href="#/doan-da-di">Xem các đoàn đã đi' + icon('phai') + '</a><a class="lien-ket" href="#/doan-da-di?co-danh-gia=1">Xem tất cả đánh giá' + icon('phai') + '</a></div>' +
        '</div>' +
      '</div></section>' +

      '<section class="khoi" aria-labelledby="h-tn"><div class="khung cuon">' +
        '<div class="khoi__dau"><div><h2 id="h-tn">Tour trong nước</h2><p>Bắc Trung Bộ là thế mạnh của Vạn An: Sầm Sơn, Hải Tiến, Cửa Lò, Thiên Cầm.</p></div>' +
          '<div class="cuon__nut"><button type="button" class="nut-tron" data-cuon="-1" aria-label="Tour trước">' + icon('trai') + '</button><button type="button" class="nut-tron" data-cuon="1" aria-label="Tour sau">' + icon('phai') + '</button></div></div>' +
        '<ul class="chip-diem" aria-label="Điểm đến Bắc Trung Bộ">' + nhaChip + '</ul>' +
        '<div class="cuon__ray" id="ray-tn" tabindex="0" aria-label="Danh sách tour trong nước, cuộn ngang">' + trongNuoc.map(theTour).join('') + '</div>' +
        '<p class="cuon__het"><a class="lien-ket" href="#/tour?loai=trong-nuoc">Xem ' + TOUR.filter(function (t) { return !t.nuoc_ngoai; }).length + ' tour trong nước' + icon('phai') + '</a></p>' +
      '</div></section>' +

      '<section class="khoi khoi--xanh" aria-labelledby="h-qt"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-qt">Tour quốc tế cho đoàn khen thưởng</h2><p>Vạn An có giấy phép lữ hành quốc tế, lo visa cho cả đoàn.</p></div><a class="lien-ket" href="#/tour?loai=quoc-te">Xem tour quốc tế' + icon('phai') + '</a></div>' +
        '<div class="lon-nho">' +
          '<a class="the-lon" href="#/tour/' + qtLon.id + '">' + anh(qtLon.anh[0], qtLon.ten, 'anh--43') +
            '<span class="the-lon__chu"><span class="the-nhan the-nhan--doan">Tour đoàn</span><h3>' + e(qtLon.ten) + '</h3><span class="gia"><small>từ </small>' + tien(qtLon.gia_tu) + '</span><small> · ' + e(qtLon.thoi_gian) + '</small></span></a>' +
          '<div class="nho-ds">' + qtNho.map(function (t) {
            return '<a class="the-ngang" href="#/tour/' + t.id + '">' + anh(t.anh[0], t.ten) + '<span><h3>' + e(t.ten) + '</h3><span class="meta"><span>' + e(t.thoi_gian) + '</span><span>' + e(t.phuong_tien) + '</span></span><span class="gia">' + tien(t.gia_tu) + '</span></span></a>';
          }).join('') + '</div>' +
        '</div>' +
      '</div></section>' +

      '<section class="khoi chuyen-doan" aria-labelledby="h-le"><div class="khung">' +
        '<p class="chuyen-doan__nho">Đi lẻ, đi nhóm nhỏ</p>' +
        '<h2 id="h-le">Chưa đủ đoàn? Ghép cùng khách khác, khởi hành hằng tuần từ Hà Nội.</h2>' +
      '</div></section>' +

      '<section class="khoi khoi--xanh" id="lich" aria-labelledby="h-lich"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-lich">Lịch khởi hành theo tháng</h2><p>Ngày nào còn chỗ thì giữ chỗ ngay. Màu xanh còn nhiều, màu nâu sắp hết.</p></div><a class="lien-ket" href="#/tour">Xem tất cả tour' + icon('phai') + '</a></div>' +
        '<div class="lich-thang"><div class="lich-thang__tab" role="group" aria-label="Chọn tháng">' +
          THANG.map(function (m, i) { return '<button type="button" class="chip" data-lich-thang="' + m + '" aria-pressed="' + (i === 0) + '">' + nhanThang(m) + '</button>'; }).join('') +
          '<span class="ghi" id="lich-dem"></span></div>' +
        '<div id="lich-bang"></div></div>' +
      '</div></section>' +

      '<section class="khoi" aria-labelledby="h-cn"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-cn">Cẩm nang cho người lo chuyến đi</h2></div><a class="lien-ket" href="#/cam-nang">Xem cẩm nang' + icon('phai') + '</a></div>' +
        '<div class="cn-trang-chu">' +
          '<a class="cn-lon" href="#/cam-nang/' + cnLon.id + '">' + anh(cnLon.anh, cnLon.tieu_de) + '<span class="meta" style="margin-top:16px"><span>' + e(cnLon.chuyen_muc) + '</span><span>' + cnLon.phut_doc + ' phút đọc</span></span><h3>' + e(cnLon.tieu_de) + '</h3><p>' + e(cnLon.tom_tat) + '</p></a>' +
          '<ul class="cn-ds">' + cnDs + '</ul>' +
        '</div>' +
      '</div></section>' +

      '<section class="khung" aria-labelledby="h-zalo"><div class="hoi-zalo">' + icon('chat') +
        '<div><h2 id="h-zalo">Hỏi lịch khởi hành qua Zalo</h2><p>Nhắn tên tour và số khách. Nhân viên trả lời ngày còn chỗ trong giờ làm việc.</p></div>' +
        '<div class="hoi-zalo__nut">' + nutZalo('nut--cam', 'Chat Zalo') + nutGoi('nut--trang') + '</div>' +
      '</div></section>';

    /* Hàng banner theo mùa: 3 banner cùng hiện, banner sau lộ mép. Nút trái phải và phím mũi tên trượt một banner; nút mờ đi khi đã tới đầu hoặc cuối hàng. */
    (function () {
      var ray = $('#mua-ray'), the = $$('.banner', ray), nut = $$('[data-mua-di]');
      function buoc() { return the[1] ? the[1].offsetLeft - the[0].offsetLeft : ray.clientWidth; }
      function di(huong) { ray.scrollBy({ left: huong * buoc(), behavior: giamCD ? 'auto' : 'smooth' }); }
      function capNhat() {
        var max = ray.scrollWidth - ray.clientWidth - 2;
        nut[0].disabled = ray.scrollLeft <= 2;
        nut[1].disabled = ray.scrollLeft >= max;
      }
      nut.forEach(function (b) { b.addEventListener('click', function () { di(+b.dataset.muaDi); }); });
      ray.addEventListener('keydown', function (ev) {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); di(ev.key === 'ArrowRight' ? 1 : -1); }
      });
      ray.addEventListener('scroll', function () { clearTimeout(ray._hen); ray._hen = setTimeout(capNhat, 80); }, { passive: true });
      window.addEventListener('resize', capNhat);
      capNhat();
    })();

    /* Bản đồ ở màn đầu: bấm chấm mở điểm đến */
    var svgDau = $('.dau-ban-do__svg');
    if (svgDau) svgDau.addEventListener('click', function (ev) { var c = ev.target.closest('[data-den]'); if (c) location.hash = c.dataset.den; });

    /* Ô tìm gọn ở màn đầu: gợi ý điểm đến và tour khi gõ */
    ganTim($('#tim-diem'), $('#tim-goi-y'), $('#tim-form'));

    /* Ảnh khảm dùng decoding="sync": đo 03/11 trên WebKit, ảnh chèn bằng innerHTML tải xong (complete, naturalWidth 1000) mà chưa giải mã khi cuộn tới, ô hiện màu nền tối; ép giải mã đồng bộ thì ảnh hiện ngay. */
    /* Đoàn đã đi, khổ rộng: ô lớn là đoàn đang chọn, ô nhỏ là các đoàn còn lại. Bấm ô nhỏ thì đổi chỗ, đưa focus về ô lớn. */
    function veKham(chon, doi) {
      $('#kham').innerHTML =
        '<article class="kham__lon' + (doi ? ' doi' : '') + '" id="kham-lon" tabindex="-1" aria-label="Đoàn ' + e(DOAN[chon].ten_doanh_nghiep) + '">' +
          '<img src="' + e(DOAN[chon].anh) + '" alt="' + e(DOAN[chon].alt) + '" decoding="sync">' + daiDoan(DOAN[chon], true) + '</article>' +
        DOAN.map(function (x, i) {
          if (i === chon) return '';
          return '<button type="button" class="kham__nho" data-kham="' + i + '" aria-label="Xem đoàn ' + e(x.ten_doanh_nghiep) + '">' +
            '<img src="' + e(x.anh) + '" alt="" decoding="sync">' +
            '<span class="kham__ten"><strong>' + e(tenNgan(x.ten_doanh_nghiep)) + '</strong><span><b class="so">' + x.so_khach + '</b> khách · ' + e(x.noiDi) + '</span></span></button>';
        }).join('');
      $$('[data-kham]').forEach(function (b) {
        b.addEventListener('click', function () { veKham(+b.dataset.kham, !giamCD); $('#kham-lon').focus({ preventScroll: true }); });
      });
    }
    veKham(0, false);

    /* Đoàn đã đi, điện thoại: thẻ trượt có snap, đếm thẻ đang xem, nút báo giá theo nơi đi của thẻ đó */
    var rayDoan = $('#doan-the'), theDoan = $$('.doan-the__o', rayDoan), henDoan = null;
    rayDoan.addEventListener('scroll', function () {
      clearTimeout(henDoan);
      henDoan = setTimeout(function () {
        var buoc = theDoan[1] ? theDoan[1].offsetLeft - theDoan[0].offsetLeft : 1;
        var i = Math.max(0, Math.min(theDoan.length - 1, Math.round(rayDoan.scrollLeft / buoc)));
        $('#doan-dem').textContent = (i + 1) + ' / ' + theDoan.length;
        $('#doan-bao-gia').href = baoGiaDoan(DOAN[i]);
      }, 100);
    }, { passive: true });

    /* Lịch tháng */
    function veLich(m) {
      var dong = [];
      TOUR.forEach(function (t) { t.lich_khoi_hanh.forEach(function (l) { if (l.ngay.slice(0, 7) === m) dong.push({ t: t, l: l }); }); });
      dong.sort(function (a, b) { return a.l.ngay < b.l.ngay ? -1 : a.l.ngay > b.l.ngay ? 1 : (a.t.loai === 'doan' ? -1 : 1); });
      $('#lich-dem').textContent = dong.length + ' chuyến trong ' + nhanThang(m).toLowerCase();
      $('#lich-bang').classList.remove('mo');
      $('#lich-bang').innerHTML = '<table class="bang"><thead><tr><th scope="col">Ngày đi</th><th scope="col">Tour</th><th scope="col">Chỗ</th><th scope="col" class="phai">Giá từ</th><th scope="col"><span class="an">Giữ chỗ</span></th></tr></thead><tbody>' +
        dong.slice(0, 8).map(function (d, i) {
          return '<tr' + (i >= 5 ? ' class="lich-them"' : '') + '><td class="ngay so">' + ngayVN(d.l.ngay) + '<small>' + thuCua(d.l.ngay) + ', ' + e(d.t.thoi_gian) + '</small></td>' +
            '<td class="c-ten"><a class="ten" href="#/tour/' + d.t.id + '">' + e(d.t.ten) + '</a></td>' +
            '<td>' + choCon(d.l.con_cho) + '</td>' +
            '<td class="phai"><span class="gia">' + tien(d.l.gia) + '</span></td>' +
            '<td class="c-nut phai">' + (d.l.con_cho ? '<a class="nut nut--cam nut--nho" href="#/dat/' + d.t.id + '?ngay=' + d.l.ngay + '">Giữ chỗ</a>' : '<a class="lien-ket" href="#/bao-gia?tour=' + d.t.id + '">Hỏi ngày khác</a>') + '</td></tr>';
        }).join('') + '</tbody></table>' +
        (dong.length > 5 ? '<p class="lich-xem-them"><button type="button" class="nut nut--vien nut--nho" data-lich-them aria-controls="lich-bang" aria-expanded="false">Xem thêm chuyến tháng này</button></p>' : '') +
        (dong.length > 8 ? '<p style="padding:12px 16px;border-top:1px solid var(--vien)"><a class="lien-ket" href="#/tour?thang=' + m + '">Xem cả ' + dong.length + ' chuyến' + icon('phai') + '</a></p>' : '');
    }
    $$('[data-lich-thang]').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('[data-lich-thang]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        veLich(b.dataset.lichThang);
      });
    });
    $('#lich-bang').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-lich-them]');
      if (!b) return;
      var mo = this.classList.toggle('mo');
      b.setAttribute('aria-expanded', String(mo));
      b.textContent = mo ? 'Thu gọn' : 'Xem thêm chuyến tháng này';
    });
    veLich(THANG[0]);

    /* Dải cuộn tour trong nước */
    $$('[data-cuon]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = $('#ray-tn');
        r.scrollBy({ left: +b.dataset.cuon * r.clientWidth * 0.8, behavior: giamCD ? 'auto' : 'smooth' });
      });
    });

    return 'Vạn An Travel · Tour đoàn và tour trọn gói';
  }

  /* Trang chủ phương án "Hồ sơ năng lực": mở bằng #/?tc=1 để so với trang chủ cũ ở #/.
     Thứ tự khối: màn đầu ảnh đoàn ghép, uy tín kèm logo, đoàn đã đi, dịch vụ cho đoàn, điểm đến, khách lẻ ghép đoàn, cẩm nang, form báo giá. */
  function trangChuHoSo() {
    napChuTay();
    var DOAN = DN.doan_mau.map(hoSoDoan);
    var SL = CT.so_lieu;
    var cdId = {};
    DN.chuyen_de.forEach(function (c) { cdId[c.id] = c; });

    /* Màn đầu bên phải: bốn ảnh đoàn thật của site cũ xếp chồng như ảnh rửa, chú thích viết tay.
       Bốn ảnh này không dùng ở khối dịch vụ và khối đoàn đã đi phía dưới. */
    var ghep = [
      { anh: ANH_DOAN.khach, chu: 'vui trên bãi biển' },
      { anh: ANH_DOAN.vong, chu: 'cả đội chung tay' },
      { anh: ANH_DOAN_MAU['gala-dinner'], chu: 'đêm gala của đoàn' },
      { anh: ANH_DOAN_MAU['su-kien'], chu: 'cả đoàn ở Cát Bà' }
    ].map(function (g, i) {
      return '<figure class="hs-ghep__o hs-ghep__o--' + (i + 1) + '"><img src="' + e(g.anh) + '" alt="Ảnh đoàn khách của Vạn An: ' + e(g.chu) + '"' + (i < 2 ? ' loading="eager"' : ' loading="lazy"') + ' decoding="async">' +
        '<figcaption class="chu-tay">' + e(g.chu) + '</figcaption></figure>';
    }).join('');

    /* Logo mẫu: hình vẽ kèm tên công ty bịa, thay bằng file logo thật khi khách đồng ý đăng.
       Mỗi logo dẫn tới trang một đoàn của công ty đó. Bỏ ba công ty đã có ở khối đoàn đã đi ngay dưới để hai khối không lặp tên. */
    var HINH_LOGO = [
      '<circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" stroke-width="3"/><path d="M12 25l8-12 8 12z" fill="currentColor"/>',
      '<rect x="5" y="5" width="30" height="30" rx="7" fill="currentColor"/><path d="M12 27V13l8 9 8-9v14" fill="none" stroke="var(--trang)" stroke-width="3" stroke-linejoin="round"/>',
      '<path d="M20 4l14 8v16l-14 8-14-8V12z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><circle cx="20" cy="20" r="5" fill="currentColor"/>',
      '<circle cx="15" cy="20" r="10" fill="currentColor" opacity="0.55"/><circle cx="25" cy="20" r="10" fill="currentColor"/>',
      '<path d="M4 32l11-20 6 10 4-6 11 16z" fill="currentColor"/>',
      '<rect x="6" y="20" width="7" height="14" fill="currentColor"/><rect x="16.5" y="12" width="7" height="22" fill="currentColor"/><rect x="27" y="5" width="7" height="29" fill="currentColor"/>',
      '<path d="M20 4l16 16-16 16L4 20z" fill="currentColor"/><path d="M20 13l7 7-7 7-7-7z" fill="var(--trang)"/>',
      '<path d="M6 34C6 18 18 6 34 6c0 16-12 28-28 28z" fill="currentColor"/><path d="M8 32L26 14" stroke="var(--trang)" stroke-width="2.5"/>',
      '<path d="M4 15q8-8 16 0t16 0M4 25q8-8 16 0t16 0" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>',
      '<path d="M20 4l14 5v10c0 9-6 14-14 17C12 33 6 28 6 19V9z" fill="currentColor"/><path d="M13 20l5 5 9-10" fill="none" stroke="var(--trang)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
      '<circle cx="20" cy="20" r="15" fill="currentColor"/><path d="M20 5a15 15 0 0 1 0 30" fill="var(--trang)" opacity="0.45"/>',
      '<path d="M6 6h28v28H6z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M6 34L34 6" stroke="currentColor" stroke-width="3"/>'
    ];
    var MAU_LOGO = ['#0B2D5C', '#0E6B5C', '#8A3B12', '#5B3F8C', '#A42A1E', '#1B5E8C'];
    var tenDaCo = DOAN.slice(0, 3).map(function (x) { return tenNgan(x.ten_doanh_nghiep); });
    var dsTatCa = dsDoan();
    var logo = KHACH_DN.filter(function (ten) { return tenDaCo.indexOf(ten) < 0; }).map(function (ten) {
      return { ten: ten, doan: dsTatCa.filter(function (d) { return tenNgan(d.ten) === ten; })[0] };
    }).filter(function (k) { return k.doan; }).slice(0, 12).map(function (k, i) {
      /* Tách tên quanh chữ "Mẫu": phần trước là ngành, phần sau là tên riêng */
      var tach = k.ten.split(/\s*Mẫu\s*/), nganh = tach[1] ? tach[0] : '', rieng = tach[1] || tach[0];
      return '<li><a class="hs-lg hs-lg--' + (i % 3) + '" style="--lg:' + MAU_LOGO[i % MAU_LOGO.length] + '" href="#/doan-da-di/' + k.doan.id + '" aria-label="Xem chuyến đi của ' + e(k.ten) + '">' +
        '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">' + HINH_LOGO[i % HINH_LOGO.length] + '</svg>' +
        '<span><small>' + e((nganh ? nganh + ' ' : '') + 'Mẫu') + '</small><b>' + e(rieng) + '</b></span></a></li>';
    }).join('');

    /* Đoàn đã đi: một đoàn lớn bên trái, hai đoàn gọn bên phải */
    function nhanDoan(x) {
      return '<ul class="hs-doan__nhan"><li><b class="so">' + x.so_khach + '</b> khách</li>' + (x.noiDi ? '<li>' + e(x.noiDi) + '</li>' : '') + (x.thang ? '<li>' + e(x.thang) + '</li>' : '') + '</ul>';
    }
    function loiDoan(x) {
      return '<blockquote>“' + e(x.loi) + '”</blockquote><p class="hs-doan__ai"><strong>' + e(x.nguoi) + '</strong><span>' + e(x.vai) + '</span></p>';
    }
    var doanLon = DOAN[0];
    var doanNho = DOAN.slice(1, 3).map(function (x) {
      return '<article class="hs-doan__nho">' + anh(x.anh, x.alt, 'anh--43') + '<div><h3>' + e(tenNgan(x.ten_doanh_nghiep)) + '</h3>' + nhanDoan(x) + loiDoan(x) + '</div></article>';
    }).join('');

    /* Dịch vụ cho đoàn: năm ô theo nhóm tour đoàn và MICE. Tên, mô tả, giá lấy từ chương trình doanh nghiệp cùng mã.
       Ô sự kiện gộp sự kiện và gala dinner, lấy giá của gala vì sự kiện báo giá theo kịch bản.
       Teambuilding và gala tính phí tổ chức, chưa gồm tour, nên ghi rõ chữ "phí tổ chức". */
    var dichVu = [
      { id: 'cong-doan', ten: 'Nghỉ mát công đoàn', anh: ANH_DOAN.bien },
      { id: 'teambuilding', ten: 'Teambuilding', anh: ANH_DOAN.tro_choi, phi: true },
      { id: 'hoi-nghi', ten: 'Hội nghị, hội thảo', anh: ANH_DOAN_MAU['hoi-nghi'] },
      { id: 'khen-thuong', ten: 'Tour khen thưởng', anh: DV_ANH['khen-thuong'], mo_ta: 'Trong nước và nước ngoài cho nhân viên xuất sắc, đại lý lớn. Vạn An lo visa, vé bay và tiệc vinh danh.' },
      { id: 'su-kien', ten: 'Sự kiện, gala dinner', anh: ANH_DOAN.gala, gia: 'gala-dinner', phi: true, mo_ta: 'Tiệc cuối năm, khai trương, kỷ niệm thành lập. Vạn An lo kịch bản, sân khấu, MC.' }
    ].map(function (d) {
      var c = cdId[d.id] || {}, gia = (cdId[d.gia || d.id] || {}).gia_tham_khao || '';
      if (d.phi) gia = gia.replace(/^Từ/, 'Phí tổ chức từ');
      return '<li><a class="hs-dv__o" href="#/doanh-nghiep?cd=' + d.id + '">' + anh(d.anh, d.ten, 'anh--34') +
        '<h3>' + e(d.ten) + '</h3><p>' + e(d.mo_ta || c.mo_ta || '') + '</p>' +
        (/\d/.test(gia) ? '<p class="hs-dv__gia so">' + e(gia) + '</p>' : '') +
        '<span class="lien-ket">Xem chương trình' + icon('phai') + '</span></a></li>';
    }).join('');

    /* Điểm đến hay đi: sáu điểm đã có trang riêng, trong nước trước, quốc tế sau */
    var diem = ['sam-son', 'ha-long', 'ninh-binh', 'sapa', 'nhat-ban', 'han-quoc'].filter(function (s) { return DIEM_ID[s]; }).map(function (s) {
      var d = DIEM_ID[s], g = giaSlug(s);
      /* Ảnh bìa đã dùng ở ô dịch vụ phía trên thì lấy ảnh kế trong bộ ảnh của điểm đến */
      var daDung = DICH_VU.some(function (x) { return x.anh === d.anh_bia; });
      return '<li><a class="hs-diem__o" href="#/diem-den/' + s + '">' + anh((daDung && (d.anh || [])[1]) || d.anh_bia || (d.anh || [])[0], d.ten, 'anh--34') +
        '<strong>' + e(d.ten) + '</strong>' + (g ? '<small>tour từ ' + tien(g) + '</small>' : '') + '</a></li>';
    }).join('');

    /* Khách lẻ: năm chuyến ghép đoàn còn chỗ gần nhất, tính từ tháng đầu của lịch */
    var n0 = new Date(), homNay = n0.getFullYear() + '-' + ('0' + (n0.getMonth() + 1)).slice(-2) + '-' + ('0' + n0.getDate()).slice(-2);
    var chuyen = [];
    TOUR.forEach(function (t) {
      var gan = t.lich_khoi_hanh.filter(function (l) { return l.ngay >= homNay && l.con_cho; }).sort(function (a, b) { return a.ngay < b.ngay ? -1 : 1; })[0];
      if (gan) chuyen.push({ t: t, l: gan });
    });
    chuyen.sort(function (a, b) { return a.l.ngay < b.l.ngay ? -1 : a.l.ngay > b.l.ngay ? 1 : 0; });
    var le = chuyen.filter(function (d) { return d.t.loai !== 'doan'; });
    if (le.length >= 5) chuyen = le;
    var dongLich = chuyen.slice(0, 5).map(function (d) {
      return '<tr><td class="ngay so">' + ngayVN(d.l.ngay) + '<small>' + thuCua(d.l.ngay) + ', ' + e(d.t.thoi_gian) + '</small></td>' +
        '<td class="c-ten"><a class="ten" href="#/tour/' + d.t.id + '">' + e(d.t.ten) + '</a></td>' +
        '<td>' + choCon(d.l.con_cho) + '</td>' +
        '<td class="phai"><span class="gia">' + tien(d.l.gia) + '</span></td>' +
        '<td class="c-nut phai"><a class="nut nut--cam nut--nho" href="#/dat/' + d.t.id + '?ngay=' + d.l.ngay + '">Giữ chỗ</a></td></tr>';
    }).join('');

    var camNang = CAM_NANG.slice(0, 3).map(function (c) {
      return '<li><a class="hs-cn__o" href="#/cam-nang/' + c.id + '">' + anh(c.anh, c.tieu_de, 'anh--32') +
        '<span class="meta"><span>' + e(c.chuyen_muc) + '</span><span>' + c.phut_doc + ' phút đọc</span></span><h3>' + e(c.tieu_de) + '</h3></a></li>';
    }).join('');

    var chonDiem = DIEM.map(function (d) { return '<option value="' + e(d.slug) + '">' + e(d.ten) + '</option>'; }).join('');

    main.innerHTML =
      '<div class="hs-so"><p class="khung">Bạn đang xem phương án 1, Hồ sơ năng lực. <a href="#/">Xem trang chủ cũ</a></p></div>' +

      '<section class="dau-trang dau-trang--ghep" aria-label="Giới thiệu Vạn An Travel"><div class="khung dau-trang__luoi">' +
        dauChuTrangChu() +
        '<div class="hs-ghep">' + ghep + '</div>' +
      '</div></section>' +

      '<section class="hs-tin" aria-label="Uy tín của Vạn An Travel"><div class="khung">' +
        '<ul class="hs-tin__dong">' +
          '<li class="hs-tin__10">' + huyHieuNam() + '<strong>' + e(SL[0].so) + ' ' + e(SL[0].don_vi) + ' kinh nghiệm</strong></li>' +
          '<li><strong>Giấy phép lữ hành quốc tế</strong><span>Số ' + e(CT.giay_phep) + ' · <a href="' + e(CT.tra_cuu) + '" target="_blank" rel="noopener">Tra cứu</a></span></li>' +
          '<li><strong class="so">' + e(SL[1].so) + ' ' + e(SL[1].don_vi) + '</strong><span>' + e(SL[1].nhan) + '</span></li>' +
          '<li><strong class="so">' + e(SL[2].so) + ' ' + e(SL[2].don_vi) + '</strong><span>' + e(SL[2].nhan) + '</span></li>' +
        '</ul>' +
        '<div class="hs-logo"><div class="hs-logo__dau"><h2>Doanh nghiệp đã chọn Vạn An <span class="nhan-mau">logo và số liệu mẫu</span></h2>' +
          '<a class="lien-ket" href="#/doan-da-di">Xem tất cả khách hàng' + icon('phai') + '</a></div><ul>' + logo + '</ul></div>' +
      '</div></section>' +

      '<section class="khoi hs-doan" aria-labelledby="h-da-di"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-da-di">Đoàn đã đi cùng Vạn An</h2><p>Ảnh chuyến đi và lời người phụ trách của từng đoàn. <span class="nhan-mau">đoàn mẫu</span></p></div>' +
          '<a class="lien-ket" href="#/doan-da-di">Xem các đoàn đã đi' + icon('phai') + '</a></div>' +
        '<div class="hs-doan__luoi">' +
          '<article class="hs-doan__lon">' + anh(doanLon.anh, doanLon.alt, 'anh--169') +
            '<div class="hs-doan__chu"><h3>' + e(tenNgan(doanLon.ten_doanh_nghiep)) + '</h3>' + nhanDoan(doanLon) + loiDoan(doanLon) +
              '<a class="nut nut--cam" href="' + baoGiaDoan(doanLon) + '">Xin báo giá đoàn tương tự</a></div></article>' +
          '<div class="hs-doan__cot">' + doanNho + '</div>' +
        '</div>' +
      '</div></section>' +

      '<section class="khoi khoi--xanh" aria-labelledby="h-dv"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-dv">Quý khách đang tìm dịch vụ tour đoàn, MICE nào?</h2><p>Năm loại chương trình các công ty đặt nhiều nhất.</p></div>' +
          '<a class="lien-ket" href="#/doanh-nghiep">Xem trang tour đoàn công ty' + icon('phai') + '</a></div>' +
        '<ul class="hs-dv">' + dichVu + '</ul>' +
      '</div></section>' +

      '<section class="khoi" aria-labelledby="h-diem"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-diem">Điểm đến đoàn hay đi</h2></div><a class="lien-ket" href="#/diem-den">Xem tất cả điểm đến' + icon('phai') + '</a></div>' +
        '<ul class="hs-diem">' + diem + '</ul>' +
      '</div></section>' +

      '<section class="khoi khoi--xanh" id="lich" aria-labelledby="h-le"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-le">Chưa đủ đoàn? Ghép cùng khách khác</h2><p>Khởi hành hằng tuần từ Hà Nội. Dưới đây là năm chuyến gần nhất còn chỗ.</p></div>' +
          '<a class="lien-ket" href="#/tour">Xem tất cả tour' + icon('phai') + '</a></div>' +
        '<div class="lich-thang"><div id="lich-bang"><table class="bang"><thead><tr><th scope="col">Ngày đi</th><th scope="col">Tour</th><th scope="col">Chỗ</th><th scope="col" class="phai">Giá từ</th><th scope="col"><span class="an">Giữ chỗ</span></th></tr></thead><tbody>' +
          dongLich + '</tbody></table></div></div>' +
      '</div></section>' +

      '<section class="khoi" aria-labelledby="h-cn"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="h-cn">Cẩm nang cho người lo chuyến đi</h2></div><a class="lien-ket" href="#/cam-nang">Xem cẩm nang' + icon('phai') + '</a></div>' +
        '<ul class="hs-cn">' + camNang + '</ul>' +
      '</div></section>' +

      '<section class="hs-gui" aria-labelledby="h-gui"><div class="khung hs-gui__luoi">' +
        '<div class="hs-gui__chu"><h2 id="h-gui">Cho Vạn An biết đoàn của Quý khách</h2>' +
          '<p>Vạn An gọi lại tư vấn trong 2 giờ làm việc, gửi kèm chương trình và báo giá.</p>' +
          '<div class="hs-gui__nut">' + nutZalo('nut--vien-trang', 'Chat Zalo') + nutGoi('nut--vien-trang') + '</div></div>' +
        '<form class="hs-gui__form" id="hs-form" novalidate>' +
          '<div class="truong"><label class="nhan-o" for="hs-khach">Số khách dự kiến</label><input class="o" id="hs-khach" name="hs-khach" type="number" inputmode="numeric" min="10" max="2000" placeholder="Ví dụ: 80"></div>' +
          '<div class="truong"><label class="nhan-o" for="hs-diem">Nơi muốn đi</label><select class="o" id="hs-diem" name="hs-diem"><option value="">Chưa biết, nhờ Vạn An gợi ý</option>' + chonDiem + '</select></div>' +
          '<button class="nut nut--cam" type="submit">Xin báo giá đoàn</button>' +
        '</form>' +
      '</div></section>';

    /* Ô tìm gọn ở màn đầu: gợi ý điểm đến và tour khi gõ */
    ganTim($('#tim-diem'), $('#tim-goi-y'), $('#tim-form'));

    /* Form ngắn cuối trang: chuyển sang trang báo giá đầy đủ, mang theo nơi muốn đi đã chọn */
    $('#hs-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var s = $('#hs-diem').value;
      location.hash = '#/bao-gia' + (s ? '?diem=' + s : '');
    });

    return 'Vạn An Travel · Tour đoàn và tour trọn gói';
  }

  /* ---------- Điểm đến: dữ liệu ---------- */
  var DIEM = VA.diem_den;
  var DIEM_ID = {};
  DIEM.forEach(function (d) { DIEM_ID[d.slug] = d; });
  var CN_ID = {};
  CAM_NANG.forEach(function (c) { CN_ID[c.id] = c; });
  var DN = VA.doanh_nghiep;
  var CD_NGAN = { 'cong-doan': 'Công đoàn', 'teambuilding': 'Teambuilding', 'gala-dinner': 'Gala dinner', 'hoi-nghi': 'Hội nghị', 'su-kien': 'Sự kiện', 'khen-thuong': 'Khen thưởng' };
  var MUC_MUA = { dep: 'Đẹp nhất', duoc: 'Đi được', tranh: 'Nên tránh' };
  var THANG_NAY = new Date().getMonth() + 1;

  function tourCuaDiem(d) {
    var ds = d.tour_ids.map(function (id) { return TOUR_ID[id]; }).filter(Boolean);
    TOUR.forEach(function (t) { if (t.diem_den_slug === d.slug && ds.indexOf(t) < 0) ds.push(t); });
    return ds;
  }
  function ngayGan(t) { var h = homNay(); return t.lich_khoi_hanh.filter(function (l) { return l.con_cho > 0 && l.ngay >= h; })[0]; }
  function giaTuDiem(d) { var ds = tourCuaDiem(d); return ds.length ? Math.min.apply(null, ds.map(function (t) { return t.gia_tu; })) : 0; }
  function vachMua(d) {
    return '<span class="vach-mua" aria-hidden="true">' + d.mua.map(function (m) { return '<i class="m-' + m.muc + (m.thang === THANG_NAY ? ' nay' : '') + '"></i>'; }).join('') + '</span>';
  }
  function theTourGan(t, anhRieng) {
    var g = ngayGan(t);
    return '<a class="the-tour" href="#/tour/' + t.id + '">' + anh(anhRieng || t.anh[0], t.ten) +
      '<div class="the-tour__than"><div>' + nhanLoai(t) + '</div><h3>' + e(t.ten) + '</h3>' +
        '<div class="the-tour__dong">' + icon('gio') + '<span>' + e(t.thoi_gian) + ', đi từ ' + e(t.khoi_hanh) + '</span></div>' +
        '<div class="the-tour__dong">' + icon('lich') + '<span>' + (g ? 'Gần nhất ' + thuCua(g.ngay) + ', ' + ngayVN(g.ngay) + ' · ' + choCon(g.con_cho) : 'Chưa có lịch, hỏi ngày riêng') + '</span></div>' +
        '<div class="the-tour__chan"><span class="gia"><small>từ </small>' + tien(t.gia_tu) + '</span><small class="so">' + lichCon(t).length + ' ngày còn chỗ</small></div>' +
      '</div></a>';
  }
  function hoiDap(ds) {
    return '<div class="hoi-dap">' + ds.map(function (q, i) {
      return '<details' + (i === 0 ? ' open' : '') + '><summary><span>' + e(q.hoi) + '</span>' + icon('xuong') + '</summary><p>' + e(q.dap) + '</p></details>';
    }).join('') + '</div>';
  }
  function hopDiem(slug) {
    var d = DIEM_ID[slug];
    if (!d) return '';
    return '<a class="hop-diem" href="#/diem-den/' + d.slug + '">' + anh(d.anh_bia, '', 'anh--43') +
      '<span><small>Cẩm nang điểm đến</small><strong>Tìm hiểu về ' + e(d.ten) + '</strong><span>Mùa đẹp, chi phí, kinh nghiệm, khách sạn</span></span>' + icon('phai') + '</a>';
  }
  function nutChat(cls, chu) { return '<button type="button" class="nut ' + (cls || 'nut--xanh') + '" data-chat aria-controls="chat" aria-expanded="false">' + icon('tro-chuyen') + '<span>' + (chu || 'Chat trực tuyến') + '</span></button>'; }
  /* Mục lục dính: bấm để cuộn, tự đánh dấu mục đang xem */
  function ganMucLuc() {
    var nav = $('.dd-muc ol');
    $$('[data-muc-den]').forEach(function (b) {
      b.addEventListener('click', function () { document.getElementById(b.dataset.mucDen).scrollIntoView({ behavior: giamCD ? 'auto' : 'smooth', block: 'start' }); });
    });
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        $$('[data-muc-den]').forEach(function (x) {
          if (x.dataset.mucDen === en.target.id) {
            x.setAttribute('aria-current', 'true');
            if (nav && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: x.parentNode.offsetLeft - 16, behavior: giamCD ? 'auto' : 'smooth' });
          } else x.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-35% 0px -55% 0px' });
    $$('.dd-khoi').forEach(function (s) { io.observe(s); });
  }

  /* ---------- Điểm đến: danh sách ---------- */
  function trangDsDiem(tham) {
    var thang = +tham.get('thang') || 0;
    if (thang < 1 || thang > 12) thang = 0;
    var oThang = '<button type="button" class="dd-thang__moi" data-dd-thang="0">Mọi tháng</button>' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<button type="button" data-dd-thang="' + m + '" aria-label="Tháng ' + m + '">Th ' + m + '</button>'; }).join('');
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Điểm đến']]) +
      '<section class="dd-ds-dau"><div><h1>Điểm đến<span>đọc kỹ trước khi chọn tour</span></h1>' +
        '<p class="dan">Mỗi điểm đến có mùa đẹp, chi phí, kinh nghiệm, khách sạn và tour đang mở bán. Đủ để bạn tự quyết, hoặc gửi link cho cả đoàn cùng xem.</p></div>' +
        '<div class="dd-thang"><p class="nhan-o" id="nhan-dd-thang">Bạn định đi tháng nào?</p><div class="dd-thang__o" role="group" aria-labelledby="nhan-dd-thang">' + oThang + '</div>' +
          '<div class="chu-giai chu-giai--mua"><span><i class="m-dep"></i>Đẹp nhất</span><span><i class="m-duoc"></i>Đi được</span><span><i class="m-tranh"></i>Nên tránh</span></div></div>' +
      '</section>' +
      '<p class="dd-ghi-thang" id="dd-ghi" aria-live="polite"></p>' +
      '<div id="dd-kq"></div></div>';

    function the(d) {
      var ds = tourCuaDiem(d);
      var m = thang ? d.mua[thang - 1] : null;
      return '<a class="dd-the' + (m ? ' co-thang m-' + m.muc : '') + '" href="#/diem-den/' + d.slug + '">' +
        '<span class="dd-the__hinh">' + anh(d.anh_bia, d.ten, 'anh--43') + (m ? '<span class="dd-the__nhan">Tháng ' + thang + ': ' + MUC_MUA[m.muc] + '</span>' : '') + '</span>' +
        '<span class="dd-the__chu"><span class="dd-the__vung">' + e(d.vung) + '</span><strong>' + e(d.ten) + '</strong>' +
          '<span class="dd-the__phu">' + e(d.tieu_de_phu) + '</span>' +
          '<span class="dd-the__mua">' + vachMua(d) + '<span>Mùa đẹp: ' + e(d.so_nhanh.mua_dep) + '</span></span>' +
          (m ? '<span class="dd-the__ghi">' + e(m.ghi_chu) + '</span>' : '') +
          '<span class="dd-the__chan"><span>' + ds.length + ' tour · từ <b class="gia">' + tien(giaTuDiem(d)) + '</b></span><span class="lien-ket">Xem điểm đến' + icon('phai') + '</span></span>' +
        '</span></a>';
    }
    var THU_MUC = { dep: 0, duoc: 1, tranh: 2 };
    function cap(ghi) {
      $$('[data-dd-thang]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.ddThang === thang)); });
      function xep(ds) { return thang ? ds.slice().sort(function (a, b) { return THU_MUC[a.mua[thang - 1].muc] - THU_MUC[b.mua[thang - 1].muc]; }) : ds; }
      var trong = xep(DIEM.filter(function (d) { return !d.nuoc_ngoai; }));
      var ngoai = xep(DIEM.filter(function (d) { return d.nuoc_ngoai; }));
      if (thang) {
        var dep = DIEM.filter(function (d) { return d.mua[thang - 1].muc === 'dep'; }).length;
        var tranh = DIEM.filter(function (d) { return d.mua[thang - 1].muc === 'tranh'; }).length;
        $('#dd-ghi').textContent = 'Tháng ' + thang + ': ' + dep + ' điểm đến đang mùa đẹp nhất, ' + tranh + ' điểm nên tránh. Điểm hợp nhất xếp lên đầu.';
      } else $('#dd-ghi').textContent = '';
      $('#dd-kq').innerHTML =
        '<section class="dd-nhom" aria-labelledby="dd-h-trong"><div class="ks-nhom__dau"><h2 id="dd-h-trong">Trong nước</h2><p>' + trong.length + ' điểm đến · Bắc Trung Bộ và miền Bắc</p></div><div class="dd-luoi">' + trong.map(the).join('') + '</div></section>' +
        '<section class="dd-nhom" aria-labelledby="dd-h-ngoai"><div class="ks-nhom__dau"><h2 id="dd-h-ngoai">Nước ngoài</h2><p>' + ngoai.length + ' điểm đến · Vạn An lo visa cho cả đoàn</p></div><div class="dd-luoi">' + ngoai.map(the).join('') + '</div></section>' +
        '<section class="khoi"><div class="mo-loi"><div><h2>Chưa thấy nơi đoàn bạn muốn đi?</h2><p>Vạn An có tour tới hơn 25 điểm đến. Gửi số khách và ngày dự kiến, báo giá trong 2 giờ.</p></div><div class="mo-loi__nut"><a class="nut nut--cam" href="#/bao-gia">Nhận báo giá đoàn</a>' + nutChat('nut--trang') + '</div></div></section>';
      ganHieuUng($('#dd-kq'));
      if (ghi) history.replaceState(null, '', '#/diem-den' + (thang ? '?thang=' + thang : ''));
    }
    $$('[data-dd-thang]').forEach(function (b) { b.addEventListener('click', function () { thang = +b.dataset.ddThang; cap(true); }); });
    cap(false);
    return 'Điểm đến · Vạn An Travel';
  }

  /* ---------- Điểm đến: khối hình ảnh thêm cho trang tổng hợp ----------
     Nội dung mẫu bằng chữ của Vạn An. Điểm đến không có mục ở đây giữ trang như cũ.
     Ảnh có tam: true là ảnh tour Nhật gần nhất, cần thay ảnh đúng chủ đề. */
  var NB = UP + 'tour/nhat-ban/';
  var NB_TU = NB + 'tour-kham-pha-nhat-ban-mua-thu-2019-ha-noi-osaka-nara-kyoto-mt-fuji-tokyo-6-ngay-5-dem-bay-vietjet/';
  var NB_HOA = NB + 'tour-ngam-hoa-anh-dao-tai-nhat-ban-5-ngay-4-dem-tokyo-odaiba-hakone-nui-fuji-lang-co-oshino-hakkai/';
  var NB_GIFU = NB + 'tour-ha-noi-nhat-ban-mua-hoa-anh-dao-5-ngay-4-dem-osaka-co-do-kyoto-gifu-nagoya-nara/';
  var DD_THEM = {
    'nhat-ban': {
      tour: 'tour-ha-noi-osaka-kyoto-nagoya-fuji-mt-tokyo-6n5d',
      h1: 'Du lịch Nhật Bản',
      mo_ta: 'Kinh nghiệm du lịch Nhật Bản: mùa đẹp, visa, chi phí tự đi và đi tour, 8 nơi nên đến, món nên ăn. Tour từ 27,8 triệu, báo giá đoàn trong 2 giờ làm việc.',
      nhanh: 'Du lịch Nhật Bản hợp nhất với chuyến 6 ngày 5 đêm. Mùa đẹp là cuối tháng 3 đến đầu tháng 4 (hoa anh đào) và tháng 10 đến 11 (lá đỏ). Tour từ 27,8 triệu đồng một khách, gồm vé bay, khách sạn, visa. Vạn An làm hồ sơ visa, xét 5 đến 7 ngày làm việc.',
      cap_nhat: '2026-11-03',
      nguoi_viet: { ten: 'Nguyễn Thu Hà', chuc_danh: 'biên tập tuyến Nhật' },
      nguoi_kiem: { ten: 'Trần Quốc Việt', chuc_danh: 'điều hành tuyến Nhật' },
      doan_anh: [
        { src: ANH_DOAN.gala, chu: 'Tiệc tối của một đoàn doanh nghiệp đi cùng Vạn An', tam: true },
        { src: ANH_DOAN.khach, chu: 'Đoàn công ty chứng khoán chụp ảnh chung cuối chuyến', tam: true }
      ],
      mua4: [
        { ten: 'Xuân', thang: 'Tháng 3 – 5', src: NB_GIFU + 'cong-vien-maruyama-vanantravel.jpg', chu: 'Ngắm anh đào ở công viên Maruyama, Kyoto', ghi: 'Hoa nở cuối tháng 3, đầu tháng 4. Giá cao, nên đặt trước 3 tháng.' },
        { ten: 'Hạ', thang: 'Tháng 6 – 8', src: NB_HOA + 'oshino-hakkai-village.jpg', chu: 'Làng Oshino Hakkai dưới chân núi Phú Sĩ', ghi: 'Nóng và mưa nhiều. Bù lại có lễ hội và pháo hoa.' },
        { ten: 'Thu', thang: 'Tháng 9 – 11', src: NB_TU + 'nara-park2-vanantravel.jpg', chu: 'Lá đỏ trong công viên Nara', ghi: 'Tháng 11 lá đỏ khắp Kyoto và Nara. Mùa đẹp nhất năm.' },
        { ten: 'Đông', thang: 'Tháng 12 – 2', src: NB_GIFU + 'nakabasshi-vanantravel.jpg', chu: 'Tuyết phủ phố cổ Takayama', ghi: 'Lạnh, ít khách, giá mềm. Hợp tắm onsen.' }
      ],
      le: { 1: 'Lễ đầu năm ở chùa', 2: 'Lễ hội tuyết Sapporo', 3: 'Lễ búp bê Hinamatsuri', 4: 'Ngắm anh đào Hanami', 5: 'Tuần lễ vàng, rất đông', 6: 'Hoa cẩm tú cầu', 7: 'Lễ hội Gion ở Kyoto', 8: 'Pháo hoa, lễ Obon', 9: 'Ngắm trăng Tsukimi', 10: 'Lá đổi màu ở miền bắc', 11: 'Lá đỏ Kyoto, Nara', 12: 'Đèn lễ hội cuối năm' },
      dia_diem: [
        { ten: 'Chùa Vàng Kinkakuji', noi: 'Kyoto', src: NB_TU + 'japan-366120-1920.jpg', chu: 'Chùa Vàng soi bóng xuống hồ Kyoko', mo_ta: 'Ngôi chùa dát lá vàng soi bóng xuống hồ. Đẹp nhất vào buổi sáng có nắng.', ve: '500 yên', gio: '9:00 – 17:00', ngay: 3 },
        { ten: 'Chùa Thanh Thủy Kiyomizu', noi: 'Kyoto', src: NB_TU + 'chua-teyumizu-dera-1-vanantravel.jpg', chu: 'Chùa gỗ Kiyomizu trên sườn đồi phía đông Kyoto', mo_ta: 'Chùa gỗ trên sườn đồi, nhìn xuống cả Kyoto. Mùa lá đỏ nên tới sớm để tránh đông.', ve: '500 yên', gio: '6:00 – 18:00', ngay: 3 },
        { ten: 'Công viên Nara', noi: 'Nara', src: NB_GIFU + 'nara-park-japan-15.jpg', chu: 'Hươu đi lại tự do dưới tán anh đào ở Nara', mo_ta: 'Hơn một nghìn con hươu đi lại tự do. Hươu cúi đầu chào khi được cho bánh.', ve: 'Miễn phí', gio: 'Mở cả ngày', ngay: 2 },
        { ten: 'Chùa Todaiji', noi: 'Nara', src: NB_TU + 'todaiji-temple-vanantravel.jpg', chu: 'Điện Phật lớn của chùa Todaiji', mo_ta: 'Điện gỗ lớn, bên trong có tượng Phật đồng cao 15 mét. Nằm ngay trong công viên Nara.', ve: '800 yên', gio: '7:30 – 17:30', ngay: 2 },
        { ten: 'Núi Phú Sĩ', noi: 'Yamanashi', src: NB_HOA + 'fuji-mountain-vanantravel.jpg', chu: 'Núi Phú Sĩ và tháp chùa Chureito mùa hoa', mo_ta: 'Ngắm núi từ hồ Kawaguchi hoặc làng Oshino Hakkai. Ngày quang mây mới thấy rõ đỉnh.', ve: 'Miễn phí', gio: 'Đẹp nhất buổi sáng', ngay: 4 },
        { ten: 'Chùa Asakusa Kannon', noi: 'Tokyo', src: NB_TU + 'asakura-kanon-vanantravel.jpg', chu: 'Cổng chùa Asakusa lên đèn buổi tối', mo_ta: 'Ngôi chùa cổ nhất Tokyo, cổng treo đèn lồng đỏ khổng lồ. Phố trước chùa bán nhiều đồ ăn vặt.', ve: 'Miễn phí', gio: 'Điện chính 6:00 – 17:00', ngay: 5 },
        { ten: 'Cung điện Hoàng gia', noi: 'Tokyo', src: NB_HOA + 'cung-dien-hoang-de-vanantravel.jpg', chu: 'Tường thành và hào nước quanh Cung điện Hoàng gia', mo_ta: 'Nơi ở của Nhật hoàng giữa trung tâm Tokyo. Đoàn chụp ảnh bên ngoài hào nước và cầu đá.', ve: 'Miễn phí', gio: 'Vườn phía đông 9:00 – 16:30', ngay: 5 },
        { ten: 'Lâu đài Osaka', noi: 'Osaka', src: NB_TU + 'lau-dai-osaka-1-vanantravel.jpg', chu: 'Lâu đài Osaka giữa hàng cây mùa thu', mo_ta: 'Lâu đài trắng mái xanh giữa công viên rộng. Tầng trên cùng nhìn ra toàn thành phố.', ve: '1.200 yên', gio: '9:00 – 17:00', ngay: 0 }
      ],
      mon: [
        { ten: 'Sushi', noi: 'Chợ cá Tsukiji, Tokyo', gia: '150 – 600 yên một đĩa', src: NB_TU + 'lake-ashi-1225979-1920.jpg', chu: 'Ảnh tạm: hồ Ashi và núi Phú Sĩ', tam: true },
        { ten: 'Mì ramen', noi: 'Quán nhỏ gần các ga tàu', gia: '900 – 1.500 yên một bát', src: NB + 'japan-3474379-1920.jpg', chu: 'Ảnh tạm: phố chùa Asakusa buổi tối', tam: true },
        { ten: 'Takoyaki', noi: 'Phố Dotonbori, Osaka', gia: '500 – 800 yên sáu viên', src: NB_GIFU + 'osaka-palace-sakura.jpg', chu: 'Ảnh tạm: lâu đài Osaka mùa hoa', tam: true },
        { ten: 'Bánh xèo okonomiyaki', noi: 'Quán có bếp ngay tại bàn, Osaka', gia: '1.000 – 1.600 yên', src: NB_GIFU + 'shirakawa-vanantravel2-1.jpg', chu: 'Ảnh tạm: làng cổ Shirakawa-go', tam: true },
        { ten: 'Bò Hida nướng xiên', noi: 'Phố cổ Takayama', gia: '600 – 1.200 yên một xiên', src: NB_GIFU + 'takayama-vanantravel2.jpg', chu: 'Ảnh tạm: phố cổ Takayama', tam: true },
        { ten: 'Kem trà xanh matcha', noi: 'Vùng trà Uji, gần Kyoto', gia: '400 – 700 yên', src: NB_TU + 'arashiyama-1449376-1920.jpg', chu: 'Ảnh tạm: vườn cây ở Arashiyama, Kyoto', tam: true }
      ],
      lo_trinh: {
        diem: [
          { ten: 'Osaka', lon: 135.5, lat: 34.69, nhan: 'trai' },
          { ten: 'Nara', lon: 135.8, lat: 34.68, nhan: 'duoi-phai', nho: true },
          { ten: 'Kyoto', lon: 135.77, lat: 35.01, nhan: 'tren-trai' },
          { ten: 'Nagoya', lon: 136.91, lat: 35.18, nhan: 'tren' },
          { ten: 'Phú Sĩ', lon: 138.73, lat: 35.36, nhan: 'duoi' },
          { ten: 'Tokyo', lon: 139.69, lat: 35.68, nhan: 'tren' }
        ],
        ngay: [
          ['Hà Nội – Osaka', 'Bay đêm, sáng hôm sau đáp sân bay Kansai.'],
          ['Nara – Osaka', 'Công viên hươu Nara, chùa Todaiji.'],
          ['Kyoto – Nagoya', 'Chùa Thanh Thủy, chùa Vàng.'],
          ['Nagoya – Phú Sĩ', 'Một chặng tàu Shinkansen, ngắm núi Phú Sĩ.'],
          ['Phú Sĩ – Tokyo', 'Cung điện Hoàng gia, chùa Asakusa.'],
          ['Tokyo – Hà Nội', 'Bay về Hà Nội trong ngày.']
        ]
      },
      visa: {
        giay: ['Hộ chiếu còn hạn trên 6 tháng, còn ít nhất 2 trang trống', 'Hai ảnh 4,5 × 4,5 cm nền trắng, chụp trong 3 tháng', 'Bản sao căn cước công dân', 'Giấy xác nhận công việc hoặc giấy phép kinh doanh', 'Sao kê tài khoản 3 tháng gần nhất hoặc sổ tiết kiệm', 'Tờ khai xin visa: Vạn An điền sẵn, khách chỉ ký'],
        xet: '5 – 7 ngày làm việc',
        phi: 'Đã gồm trong giá tour. Tự làm khoảng 3 – 3,8 triệu (phí mới từ 1/7/2026).',
        nop: 'Trước ngày bay ít nhất 30 ngày. Đoàn doanh nghiệp nộp trước 60 ngày.'
      },
      hanh_ly: [
        ['vali', 'Hành lý', '20 kg ký gửi và 7 kg xách tay theo vé tour.'],
        ['o-cam', 'Ổ cắm', 'Điện 100V, chân dẹt hai chấu. Sạc điện thoại dùng được.'],
        ['sim', 'Sim, eSIM', 'Mua eSIM 5 – 7 ngày trước khi bay, khoảng 200 – 350 nghìn.'],
        ['tien', 'Tiền mặt', 'Đổi sẵn 20 – 30 nghìn yên ở Việt Nam để ăn vặt, mua quà.'],
        ['the', 'Thẻ ngân hàng', 'Visa, Mastercard dùng được ở siêu thị và cửa hàng lớn.'],
        ['ao', 'Quần áo', 'Mùa đông mang áo giữ nhiệt. Xuân và thu cần áo khoác mỏng.'],
        ['giay', 'Giày', 'Giày êm, dễ cởi. Nhiều chùa và quán ăn phải bỏ giày.'],
        ['thuoc', 'Thuốc', 'Thuốc dùng hằng ngày kèm đơn. Mang đủ cho cả chuyến.']
      ],
      phuong_tien: [
        { ten: 'Tàu cao tốc Shinkansen', src: NB_HOA + 'sky-tree-tokyo-vanantravel.jpg', chu: 'Ảnh tạm: tháp Skytree, Tokyo', tam: true, ghi: 'Chạy 300 km/giờ, đúng giờ tới từng phút. Tour Vạn An đi một chặng ở ngày 4.' },
        { ten: 'Tàu điện ngầm', src: NB_HOA + 'tokyo-metropolitan-government.jpg', chu: 'Ảnh tạm: toà thị chính Tokyo', tam: true, ghi: 'Tokyo có 13 tuyến tàu ngầm. Bảng chỉ dẫn có chữ Latin và số ga.' },
        { ten: 'Thẻ IC Suica, ICOCA', src: NB_TU + 'asakusa.jpg', chu: 'Ảnh tạm: cổng Kaminarimon, Asakusa', tam: true, ghi: 'Nạp tiền một lần, chạm thẻ để qua cổng ga. Trả được cả ở cửa hàng tiện lợi.' }
      ],
      chi_phi_gom: [true, true, true, false, false],
      ks_meo: [
        ['gio', 'Nhận phòng từ 15 giờ, trả phòng trước 10 giờ. Gửi hành lý ở lễ tân được.'],
        ['giuong', 'Phòng ở Nhật nhỏ. Hai va li lớn mở cùng lúc sẽ chật lối đi.'],
        ['nguoi', 'Khách sạn kiểu Nhật ngủ nệm trên chiếu. Bồn onsen chung tách nam nữ.'],
        ['khien', 'Không cần để tiền tip. Phục vụ đã gồm trong giá phòng.']
      ],
      nen: ['Đứng bên trái thang cuốn ở Tokyo, bên phải ở Osaka', 'Giữ rác trong túi, về khách sạn mới bỏ', 'Tắm sạch trước khi xuống bồn onsen', 'Cởi giày trước khi bước lên chiếu tatami', 'Xếp hàng khi lên tàu và vào quán', 'Có mặt ở điểm hẹn sớm 5 phút'],
      khong: ['Nói to hoặc gọi điện thoại trên tàu', 'Vừa đi vừa ăn ngoài phố', 'Cắm đũa thẳng đứng vào bát cơm', 'Để tiền tip trên bàn', 'Chụp ảnh người khác khi chưa hỏi', 'Hút thuốc ngoài khu vực cho phép'],
      /* Đường bờ biển Natural Earth 1:50m (public domain), giản lược, đã chiếu sẵn lên khung 640 × 640 */
      bo: 'M442 227L436 226L439 225L441 218L441 217L437 216L438 211L440 206L450 197L451 200L448 211L454 212L450 222ZM272 439L266 444L262 443L259 441L258 438L263 434L267 428L273 423L275 423L270 432ZM29 562L25 564L25 562L23 561L26 558L24 555L26 548L25 545L33 544L35 547L35 556ZM84 480L93 482L104 477L107 478L110 480L111 483L111 486L102 500L111 501L120 501L118 505L117 509L122 513L121 518L125 521L124 525L112 540L108 548L98 583L99 589L98 596L92 612L87 611L82 609L79 610L77 613L80 621L70 629L59 635L59 632L63 627L64 620L64 613L60 604L60 601L64 600L65 596L64 594L58 593L53 602L51 608L52 612L57 620L54 625L35 618L32 611L40 609L41 600L38 594L34 590L36 585L35 579L35 571L36 569L41 567L45 563L53 549L57 539L53 538L50 537L53 532L52 526L47 519L44 510L37 505L31 510L34 515L34 525L36 525L39 524L41 525L43 531L42 534L40 536L37 535L33 531L28 530L23 533L18 539L13 542L16 532L10 523L8 516L9 512L14 517L16 522L20 525L25 525L20 515L4 502L6 495L8 494L17 497L18 493L16 490L21 487L29 485L33 480L39 480L43 478L47 472L49 466L61 460L67 461L73 464L78 476ZM243 441L250 443L257 442L257 453L260 460L259 465L262 467L252 472L244 479L237 490L234 501L223 489L218 486L207 485L189 494L182 511L180 514L176 517L174 525L168 531L165 531L160 529L157 530L160 522L150 521L150 516L146 512L149 508L149 505L151 501L151 498L147 498L145 496L146 490L139 491L129 496L127 496L131 492L143 485L157 475L164 456L172 450L175 451L178 456L182 460L185 460L192 457L199 458L204 455L206 452L207 448L205 441L210 442L216 438L222 435L229 434L236 437ZM586 14L588 15L598 12L595 30L597 53L598 59L602 64L607 68L615 79L625 108L624 130L620 143L620 149L617 151L614 155L608 158L606 164L602 170L600 186L598 192L593 193L588 193L580 196L573 207L571 213L571 219L575 234L577 248L575 269L573 276L565 285L561 292L556 306L556 313L554 322L556 332L563 345L569 353L557 356L548 365L546 372L546 380L543 385L528 394L521 402L517 401L515 399L517 395L516 392L518 382L516 378L520 375L522 371L529 364L530 361L524 356L517 357L514 359L513 366L508 371L508 377L510 380L512 381L509 387L507 387L503 381L499 378L487 379L483 383L482 387L481 390L481 399L479 406L474 414L470 418L467 419L463 414L465 403L465 398L470 394L466 390L461 389L454 391L450 397L442 405L438 412L434 420L424 418L402 416L391 418L378 421L379 419L389 414L389 410L377 410L375 407L373 406L372 407L372 413L371 413L369 412L369 408L368 397L370 394L368 392L365 393L360 397L354 409L352 415L356 421L369 430L369 433L368 437L365 438L352 441L341 445L321 482L310 487L298 483L292 473L284 462L281 456L282 445L280 439L288 433L294 426L296 423L296 419L293 417L285 417L277 418L271 416L262 410L254 410L237 413L223 424L219 426L209 427L197 430L185 435L182 438L176 436L164 441L158 441L152 439L146 435L141 437L137 442L132 466L130 465L112 453L99 455L87 459L79 455L71 457L69 440L73 435L75 432L82 432L88 432L93 431L105 419L118 412L128 402L138 395L156 378L160 371L171 365L183 362L188 363L194 368L200 366L206 365L212 366L224 366L236 364L248 358L269 356L284 351L288 353L288 356L287 360L288 363L291 364L309 366L315 363L326 355L330 350L326 344L325 337L328 329L333 323L343 314L360 291L362 279L361 264L367 253L385 246L391 245L392 247L392 250L383 259L377 263L371 266L370 269L375 274L376 278L376 286L381 290L387 291L392 290L401 279L421 272L430 267L436 266L441 263L457 248L460 242L466 230L469 225L487 215L493 210L495 207L501 186L504 180L512 169L515 163L521 142L527 131L528 119L528 111L525 105L522 103L516 103L512 101L513 98L519 97L520 95L524 88L526 80L526 77L521 64L521 60L523 56L526 52L535 50L539 45L542 36L541 26L544 22L547 23L553 23L556 24L559 42L562 46L565 46L569 40L572 40L581 43L584 41L586 37L588 30L587 24L585 21L579 24L565 28L565 21L568 10L570 7L572 6L580 9Z'
    }
  };
  /* Bản đồ SVG: bờ biển đã chiếu sẵn, chấm chiếu cùng phép: x = (kinh độ − 129,5) × 50, y = (41,6 − vĩ độ) × 60 */
  function banDo(th) {
    function xy(lon, lat) { return [Math.round((lon - 129.5) * 500) / 10, Math.round((41.6 - lat) * 600) / 10]; }
    var bo = '<path class="dd-bd__dat" d="' + th.bo + '"/>';
    var ds = th.lo_trinh.diem;
    var duong = ds.map(function (p) { return xy(p.lon, p.lat).join(' '); }).join(' ');
    var keo = { trai: [-14, 8, 'end'], duoi: [0, 34, 'middle'], tren: [0, -18, 'middle'], 'tren-trai': [-12, -14, 'end'], 'duoi-phai': [8, 30, 'start'] };
    var cham = ds.map(function (p) {
      var q = xy(p.lon, p.lat), k = keo[p.nhan];
      return '<circle class="dd-bd__cham' + (p.nho ? ' nho' : '') + '" cx="' + q[0] + '" cy="' + q[1] + '" r="' + (p.nho ? 6 : 9) + '"/>' +
        '<text class="dd-bd__ten" x="' + (q[0] + k[0]) + '" y="' + (q[1] + k[1]) + '" text-anchor="' + k[2] + '">' + e(p.ten) + '</text>';
    }).join('');
    var kansai = xy(135.24, 34.43);
    return '<svg class="dd-bd__hinh" viewBox="0 170 640 470" role="img" aria-labelledby="dd-bd-t"><title id="dd-bd-t">Bản đồ lộ trình tour Nhật Bản 6 ngày: Osaka, Nara, Kyoto, Nagoya, núi Phú Sĩ, Tokyo</title>' +
      bo + '<path class="dd-bd__bay" d="M190 572 Q 250 520 ' + kansai.join(' ') + '"/><text class="dd-bd__ghi" x="210" y="566">Bay từ Hà Nội</text>' +
      '<polyline class="dd-bd__duong" points="' + duong + '"/>' + cham + '</svg>';
  }

  /* ---------- Điểm đến: trang tổng hợp ---------- */
  function trangCtDiem(slug) {
    var d = DIEM_ID[slug];
    if (!d) return trang404();
    var tours = tourCuaDiem(d);
    var ks = d.khach_san_ids.map(function (id) { return KS_ID[id]; }).filter(Boolean);
    var cn = d.cam_nang_ids.map(function (id) { return CN_ID[id]; }).filter(Boolean);
    CAM_NANG.forEach(function (x) { if (x.muc && x.diem_den_slug === slug && cn.indexOf(x) < 0) cn.unshift(x); });
    var sn = d.so_nhanh;
    var giaTour = giaTuDiem(d);
    var so = [['Thời gian đi', sn.thoi_gian_di], ['Mùa đẹp', sn.mua_dep], ['Chi phí', sn.chi_phi_tu], ['Giấy tờ', sn.giay_to]];
    if (d.nuoc_ngoai) so = so.concat([['Ngôn ngữ', sn.ngon_ngu], ['Tiền tệ', sn.tien_te], ['Chênh giờ', sn.chenh_gio]]);
    var th = DD_THEM[slug];
    var MUC = th ?
      [['gioi-thieu', 'Giới thiệu'], ['mua', 'Mùa và lễ hội'], ['dia-diem', 'Địa điểm'], ['an-gi', 'Ăn gì'], ['lo-trinh', 'Lộ trình'], ['tour', 'Tour ' + d.ten], ['chuan-bi', 'Chuẩn bị'], ['chi-phi', 'Chi phí'], ['khach-san', 'Khách sạn'], ['ung-xu', 'Nên và không nên'], ['hoi-dap', 'Hỏi đáp'], ['cam-nang', 'Cẩm nang']] :
      [['gioi-thieu', 'Giới thiệu'], ['diem-nhan', 'Điểm nhấn'], ['mua', 'Mùa đi'], ['tour', 'Tour ' + d.ten], ['kinh-nghiem', 'Kinh nghiệm'], ['chi-phi', 'Chi phí'], ['khach-san', 'Khách sạn'], ['cam-nang', 'Cẩm nang'], ['hoi-dap', 'Hỏi đáp']];
    var soMuc = {};
    MUC.forEach(function (m, i) { soMuc[m[0]] = String(i + 1).padStart(2, '0'); });
    function dauKhoi(ma, tieu, phu) {
      return '<div class="dd-khoi__dau"><span class="dd-khoi__so" aria-hidden="true">' + soMuc[ma] + '</span><div><h2 id="dd-h-' + ma + '">' + tieu + '</h2>' + (phu ? '<p>' + phu + '</p>' : '') + '</div></div>';
    }
    function khoi(ma, tieu, phu, than) {
      return '<section class="dd-khoi" id="dd-' + ma + '" aria-labelledby="dd-h-' + ma + '">' + dauKhoi(ma, tieu, phu) + than + '</section>';
    }
    var noiKs = ks[0] ? ks[0].noi_slug : '';
    /* Không lặp ảnh bìa: điểm nhấn và thẻ tour trùng ảnh bìa thì lấy ảnh khác của điểm đến */
    var anhDung = [d.anh_bia];
    function anhKhac(a) {
      if (anhDung.indexOf(a) < 0) { anhDung.push(a); return a; }
      var k = d.anh.filter(function (x) { return anhDung.indexOf(x) < 0; })[0] || a;
      anhDung.push(k); return k;
    }
    var nhan = d.diem_nhan.map(function (n) { return Object.assign({}, n, { anh: anhKhac(n.anh) }); });
    var anhTour = {};
    tours.forEach(function (t) { anhTour[t.id] = t.anh[0] === d.anh_bia ? (t.anh.filter(function (x) { return anhDung.indexOf(x) < 0; })[0] || t.anh[1] || t.anh[0]) : t.anh[0]; });
    var lich = d.mua.map(function (m) {
      return '<button type="button" class="lich-12__o m-' + m.muc + (m.thang === THANG_NAY ? ' nay' : '') + '" data-mua="' + m.thang + '" aria-pressed="' + (m.thang === THANG_NAY) + '">' +
        '<strong>Tháng ' + m.thang + '</strong><span>' + MUC_MUA[m.muc] + '</span>' + (th ? '<em class="lich-12__le">' + e(th.le[m.thang]) + '</em>' : '') + (m.thang === THANG_NAY ? '<small>tháng này</small>' : '') + '</button>';
    }).join('');

    /* Mảnh dùng cho khối hình ảnh: ảnh có chú thích, dòng gắn tour */
    var tourTh = th ? TOUR_ID[th.tour] || tours[0] : null;
    function hinh(a, kieu) {
      return '<figure class="dd-hinh">' + anh(a.src, a.chu, kieu || 'anh--43') + '<figcaption>' + e(a.chu) + (a.tam ? ' <span class="nhan-mau">ảnh tạm</span>' : '') + '</figcaption></figure>';
    }
    function ganTour(chu) {
      return tourTh ? '<p class="dd-gan">' + icon('ghim') + '<span>' + chu + '</span><a class="lien-ket" href="#/tour/' + tourTh.id + '">Xem tour ' + e(tourTh.thoi_gian) + icon('phai') + '</a></p>' : '';
    }
    function ghiTam(a) { return a.tam ? '<span class="dd-hinh__nho">' + e(a.chu) + ' <span class="nhan-mau">ảnh tạm</span></span>' : ''; }
    function lienKetCn(id, chu) { return CN_ID[id] ? '<a class="lien-ket" href="#/cam-nang/' + id + '">' + chu + icon('phai') + '</a>' : ''; }

    var K = {};
    K['gioi-thieu'] = khoi('gioi-thieu', 'Giới thiệu ' + e(d.ten), '',
      '<div class="dd-gt"><div class="dd-gt__chu">' + d.gioi_thieu.map(function (p, i) { return '<p' + (i === 0 ? ' class="dan"' : '') + '>' + e(p) + '</p>'; }).join('') + '</div>' +
      '<aside class="dd-doan" aria-label="Thông tin cho đoàn doanh nghiệp"><h3>Cho đoàn doanh nghiệp</h3>' +
        '<ul class="dn-tag">' + d.doan.phu_hop.map(function (c) { return '<li>' + e(CD_NGAN[c] || c) + '</li>'; }).join('') + '</ul>' +
        '<dl><div><dt>Hội trường</dt><dd>' + e(d.doan.suc_chua_hoi_truong) + '</dd></div><div><dt>Nơi tổ chức gala</dt><dd>' + d.doan.dia_diem_gala.map(e).join('<br>') + '</dd></div></dl>' +
        '<p>' + e(d.doan.ghi_chu_doan) + '</p><a class="lien-ket" href="#/doanh-nghiep">Dịch vụ cho doanh nghiệp' + icon('phai') + '</a></aside></div>' +
      (th ? '<div class="dd-gt__doan">' + th.doan_anh.map(function (a) { return hinh(a, 'anh--rong'); }).join('') + '</div>' +
        ganTour('Đoàn doanh nghiệp đi Nhật cùng Vạn An thường chọn lộ trình 6 ngày Osaka – Tokyo.') : ''));
    K['diem-nhan'] = khoi('diem-nhan', 'Năm điểm nhấn không nên bỏ qua', '',
      '<div class="dd-nhan">' + nhan.map(function (n, i) {
        return '<article class="dd-nhan__muc">' + anh(n.anh, n.ten, 'anh--43') + '<div><span class="dd-nhan__so" aria-hidden="true">' + String(i + 1).padStart(2, '0') + '</span><h3>' + e(n.ten) + '</h3><p>' + e(n.mo_ta) + '</p></div></article>';
      }).join('') + '</div>');
    K['mua'] = khoi('mua', th ? 'Mùa đẹp và lễ hội' : 'Đi tháng nào đẹp', 'Bấm vào một tháng để xem lý do' + (th ? ', lễ hội' : '') + ' và lịch khởi hành trong tháng đó.',
      (th ? '<div class="dd-mua4">' + th.mua4.map(function (m) {
        return '<figure class="dd-hinh">' + anh(m.src, m.chu, 'anh--43') + '<figcaption><strong>' + m.ten + ' <span class="so">· ' + m.thang + '</span></strong>' + e(m.ghi) + '<span class="dd-hinh__nho">' + e(m.chu) + '</span></figcaption></figure>';
      }).join('') + '</div>' : '') +
      '<div class="lich-12' + (th ? ' lich-12--le' : '') + '" role="group" aria-label="Mùa đi theo 12 tháng">' + lich + '</div>' +
      '<div class="chu-giai chu-giai--mua"><span><i class="m-dep"></i>Đẹp nhất</span><span><i class="m-duoc"></i>Đi được</span><span><i class="m-tranh"></i>Nên tránh</span></div>' +
      '<div class="lich-12__ct" id="mua-ct" aria-live="polite"></div>' +
      (th ? '<p class="dd-them">' + lienKetCn('mua-dep-nhat-ban-theo-thang', 'Đọc chi tiết: du lịch Nhật Bản tháng nào đẹp') + '</p>' : ''));
    K['tour'] = khoi('tour', 'Tour ' + e(d.ten) + ' đang mở bán', 'Giá từ là giá ngày rẻ nhất trong lịch. Bấm thẻ để xem lịch trình, khách sạn và giữ chỗ.',
      '<div class="dd-tour">' + tours.map(function (t) { return theTourGan(t, anhTour[t.id]); }).join('') +
        '<div class="dd-tour__doan"><h3>Đoàn từ 20 khách?</h3><p>Vạn An làm lịch trình riêng theo ngày của công ty, có thể thêm gala, teambuilding, hội nghị.</p><a class="nut nut--cam" href="#/bao-gia?diem=' + d.slug + '">Nhận báo giá trong 2 giờ</a></div>' +
      '</div>');
    K['kinh-nghiem'] = khoi('kinh-nghiem', 'Kinh nghiệm đi ' + e(d.ten), '',
      '<div class="dd-kn">' + d.kinh_nghiem.map(function (k) { return '<article><h3>' + e(k.tieu_de) + '</h3><p>' + e(k.noi_dung) + '</p></article>'; }).join('') + '</div>');
    var gom = th ? th.chi_phi_gom : null;
    K['chi-phi'] = khoi('chi-phi', 'Chi phí tham khảo', 'Mức chi cho một khách nếu tự đi. Đi tour thì phần lớn đã gồm trong giá.',
      '<div class="dd-cp"><table class="bang-tt' + (gom ? ' bang-tt--gom' : '') + '"><caption class="an">Chi phí tham khảo một khách</caption><thead><tr><th scope="col">Khoản chi</th><th scope="col">Khoảng</th>' + (gom ? '<th scope="col">Tour Vạn An</th>' : '') + '</tr></thead><tbody>' +
        d.chi_phi.map(function (c, i) {
          return '<tr><th scope="row">' + e(c.hang_muc) + '</th><td class="so">' + e(c.khoang) + '</td>' +
            (gom ? '<td class="dd-cp__gom">' + (gom[i] ? '<span class="the-nhan">' + icon('dung') + 'Đã gồm</span>' : '<span class="dd-cp__tu">Tự trả</span>') + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table>' +
      '<div class="dd-cp__tour"><p>Tour trọn gói ' + e(d.ten) + ' từ</p><strong class="so">' + tien(giaTour) + '</strong><p>một khách, đã gồm xe, khách sạn, ăn theo chương trình và hướng dẫn viên.</p><button type="button" class="lien-ket" data-toi="dd-tour">Xem tour' + icon('phai') + '</button></div></div>' +
      (th ? '<p class="dd-them">' + lienKetCn('chi-phi-du-lich-nhat-ban', 'Đọc chi tiết: chi phí đi Nhật tự túc và đi tour') + '</p>' : ''));
    K['khach-san'] = khoi('khach-san', 'Khách sạn Vạn An hay đặt', 'Những khách sạn dùng trong tour ' + e(d.ten) + '. Bấm để xem ảnh, tiện nghi và tour đi kèm.',
      '<div class="ks-trong-tour">' + ks.map(function (k) { return '<a class="ks-nho" href="#/khach-san/' + k.id + '">' + anh(k.anh[0], k.ten) + '<span><strong>' + e(k.ten) + '</strong>' + saoKs(k.sao) + '<span style="display:block">' + e(k.khoang_cach) + '</span><span class="lien-ket">Xem khách sạn' + icon('phai') + '</span></span></a>'; }).join('') + '</div>' +
      (th ? '<h3 class="dd-tieu-nho">Mẹo ở khách sạn Nhật</h3><ul class="dd-meo">' + th.ks_meo.map(function (m) { return '<li>' + icon(m[0]) + '<span>' + e(m[1]) + '</span></li>'; }).join('') + '</ul>' +
        ganTour('Tour 6 ngày ở khách sạn 3 sao, 2 khách một phòng. Phòng đơn phụ thu.') : '') +
      (noiKs ? '<p style="margin-top:12px"><a class="lien-ket" href="#/khach-san?noi=' + noiKs + '">Tất cả khách sạn ở ' + e(d.ten) + icon('phai') + '</a></p>' : ''));
    K['cam-nang'] = khoi('cam-nang', 'Bài viết về ' + e(d.ten), th ? 'Bài dài tách riêng để trang này gọn. Đọc khi cần chi tiết.' : '',
      '<div class="cn-the-luoi">' + cn.map(function (x) { return '<a class="cn-the" href="#/cam-nang/' + x.id + '">' + anh(x.anh, x.tieu_de) + '<span class="meta"><span class="the-nhan">' + e(x.chuyen_muc) + '</span><span>' + x.phut_doc + ' phút đọc</span></span><h3>' + e(x.tieu_de) + '</h3></a>'; }).join('') + '</div>');
    K['hoi-dap'] = khoi('hoi-dap', 'Hỏi đáp về ' + e(d.ten), '', hoiDap(d.hoi_dap));

    if (th) {
      K['dia-diem'] = khoi('dia-diem', 'Tám nơi nên đến', 'Giá vé và giờ mở cửa là số tham khảo, kiểm lại trước ngày đi. <span class="nhan-mau">giá mẫu</span>',
        '<div class="dd-dia">' + th.dia_diem.map(function (p) {
          return '<article class="dd-dia__muc">' + hinh(p) + '<div class="dd-dia__chu"><p class="dd-dia__noi">' + icon('ghim') + e(p.noi) + '</p><h3>' + e(p.ten) + '</h3><p>' + e(p.mo_ta) + '</p>' +
            '<dl class="dd-dia__so"><div><dt>Giá vé</dt><dd class="so">' + e(p.ve) + '</dd></div><div><dt>Giờ mở cửa</dt><dd class="so">' + e(p.gio) + '</dd></div></dl>' +
            (p.ngay && tourTh ? '<a class="dd-dia__tour" href="#/tour/' + tourTh.id + '">' + icon('lich') + 'Ngày ' + p.ngay + ' tour ' + e(tourTh.thoi_gian) + '</a>' : '<a class="dd-dia__tour dd-dia__tour--rieng" href="#/bao-gia?diem=' + d.slug + '">' + icon('cong') + 'Đoàn riêng thêm được</a>') +
            '</div></article>';
        }).join('') + '</div>' +
        '<p class="dd-them">' + lienKetCn('lich-trinh-nhat-ban-6-ngay-mua-la-do-cho-nguoi-di-lan-dau', 'Đọc chi tiết: lịch trình Nhật Bản 6 ngày cho người đi lần đầu') + '</p>');
      K['an-gi'] = khoi('an-gi', 'Ăn gì ở Nhật', '1.000 yên khoảng 170 nghìn đồng. <span class="nhan-mau">tỉ giá mẫu</span>',
        '<div class="dd-an" role="region" aria-label="Món ăn nên thử, trượt ngang để xem thêm" tabindex="0">' + th.mon.map(function (m) {
          return '<figure class="dd-an__mon">' + anh(m.src, m.ten + ' – ' + m.chu, 'anh--vuong') + '<figcaption><h3>' + e(m.ten) + '</h3><p>' + icon('ghim') + e(m.noi) + '</p><p class="dd-an__gia so">' + e(m.gia) + '</p>' + ghiTam(m) + '</figcaption></figure>';
        }).join('') + '</div><p class="dd-an__goi-y" aria-hidden="true">Trượt ngang để xem thêm món</p>' +
        ganTour('Bữa ăn trong tour có món Nhật và vài bữa món Á. Ai ăn chay hoặc dị ứng báo trước khi đặt.') +
        '<p class="dd-them">' + lienKetCn('an-gi-o-nhat-ban', 'Đọc chi tiết: ăn gì ở Nhật và ăn ở đâu') + '</p>' +
        '<p class="dd-them">' + lienKetCn('mua-gi-o-nhat-12-mon-qua-duoi-2-trieu-dong', 'Mua gì làm quà: 12 món dưới 2 triệu') + '</p>');
      K['lo-trinh'] = khoi('lo-trinh', 'Lộ trình tour bán chạy', 'Sáu ngày từ Osaka tới Tokyo. Đường nét đứt là chặng đoàn đi.',
        '<div class="dd-bd"><div class="dd-bd__khung">' + banDo(th) + '</div>' +
        '<ol class="dd-bd__ngay">' + th.lo_trinh.ngay.map(function (n, i) { return '<li><span class="dd-bd__so so" aria-hidden="true">N' + (i + 1) + '</span><div><strong>Ngày ' + (i + 1) + ' · ' + e(n[0]) + '</strong><p>' + e(n[1]) + '</p></div></li>'; }).join('') + '</ol></div>' +
        ganTour('Đây là lộ trình tour Hà Nội – Osaka – Tokyo. Đoàn riêng đổi được thứ tự và số ngày.') +
        '<p class="dd-them">' + lienKetCn('lich-trinh-nhat-ban-6-ngay-mua-la-do-cho-nguoi-di-lan-dau', 'Đọc lịch trình chi tiết từng ngày') + '</p>');
      var v = th.visa;
      K['chuan-bi'] = khoi('chuan-bi', 'Chuẩn bị trước khi đi', 'Ba việc cần lo: visa, hành lý và cách đi lại.',
        '<h3 class="dd-tieu-nho">Visa và giấy tờ</h3>' +
        '<div class="dd-cb"><div><p class="dd-cb__dan">Giấy tờ khách nộp cho Vạn An:</p><ul class="dd-cb__ds">' + v.giay.map(function (g) { return '<li>' + icon('dung') + '<span>' + e(g) + '</span></li>'; }).join('') + '</ul></div>' +
          '<aside class="dd-cb__hop" aria-label="Vạn An làm hồ sơ visa"><h4>Vạn An làm hồ sơ</h4><dl>' +
            '<div><dt>Thời gian xét</dt><dd class="so">' + e(v.xet) + '</dd></div><div><dt>Phí</dt><dd>' + e(v.phi) + '</dd></div><div><dt>Nộp hồ sơ</dt><dd>' + e(v.nop) + '</dd></div></dl>' +
            '<button type="button" class="nut nut--vien nut--nho" data-tai-giay>' + icon('tai') + '<span>Tải danh sách giấy tờ</span></button>' +
            lienKetCn('visa-nhat-ban-tu-a-den-z', 'Đọc chi tiết: visa Nhật Bản từ A đến Z') +
            lienKetCn('chuan-bi-visa-nhat-ban-cho-doan-doanh-nghiep', 'Đọc bài visa cho đoàn') + '</aside></div>' +
        '<h3 class="dd-tieu-nho">Hành lý, sim và tiền</h3>' +
        '<ul class="dd-o8">' + th.hanh_ly.map(function (h) { return '<li>' + icon(h[0]) + '<strong>' + e(h[1]) + '</strong><span>' + e(h[2]) + '</span></li>'; }).join('') + '</ul>' +
        '<h3 class="dd-tieu-nho">Đi lại trong nước Nhật</h3>' +
        '<div class="dd-pt">' + th.phuong_tien.map(function (p) { return '<figure class="dd-hinh">' + anh(p.src, p.ten + ' – ' + p.chu, 'anh--rong') + '<figcaption><h4>' + e(p.ten) + '</h4><p>' + e(p.ghi) + '</p>' + ghiTam(p) + '</figcaption></figure>'; }).join('') + '</div>' +
        ganTour('Đi tour thì xe đoàn đưa đón suốt chuyến. Tour đã gồm phí visa và vé máy bay.'));
      K['ung-xu'] = khoi('ung-xu', 'Nên và không nên', 'Người Nhật để ý những điều nhỏ. Làm đúng thì đi đâu cũng được đón tiếp tốt.',
        '<div class="dd-ux"><div class="dd-ux__cot dd-ux__cot--nen"><h3>' + icon('dung') + 'Nên</h3><ul>' + th.nen.map(function (x) { return '<li>' + icon('dung') + '<span>' + e(x) + '</span></li>'; }).join('') + '</ul></div>' +
        '<div class="dd-ux__cot dd-ux__cot--khong"><h3>' + icon('sai') + 'Không nên</h3><ul>' + th.khong.map(function (x) { return '<li>' + icon('sai') + '<span>' + e(x) + '</span></li>'; }).join('') + '</ul></div></div>' +
        ganTour('Hướng dẫn viên Vạn An nhắc lại các điều này trên xe ngày đầu.'));
    }

    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Điểm đến', '#/diem-den'], [d.ten]]) +
      '<section class="dd-dau" aria-labelledby="dd-h1">' +
        '<div class="dd-dau__anh">' + anh(d.anh_bia, d.ten + ', ảnh đại diện', 'anh--rong', '', true) + '</div>' +
        '<div class="dd-dau__chu"><p class="nho">' + e(d.vung) + ' · ' + (d.nuoc_ngoai ? 'Nước ngoài' : 'Trong nước') + '</p>' +
          '<h1 id="dd-h1">' + e(th && th.h1 ? th.h1 : d.ten) + '</h1><p class="phu">' + e(d.tieu_de_phu) + '</p>' +
          '<div class="dd-dau__nut"><button type="button" class="nut nut--trang" data-toi="dd-tour">Xem ' + tours.length + ' tour, từ ' + tien(giaTour) + '</button><a class="nut nut--cam" href="#/bao-gia?diem=' + d.slug + '">Nhận báo giá đoàn</a></div>' +
        '</div></section>' +
      (th && th.nhanh ? '<p class="dd-nhanh">' + e(th.nhanh) + '</p>' +
        '<p class="dd-cap-nhat">Cập nhật ' + ngayVN(th.cap_nhat, true) + ' · Viết: ' + e(th.nguoi_viet.ten) + ', ' + e(th.nguoi_viet.chuc_danh) + ' · Kiểm: ' + e(th.nguoi_kiem.ten) + ', ' + e(th.nguoi_kiem.chuc_danh) + ' <span class="nhan-mau">tên mẫu</span></p>' : '') +
      '<dl class="dd-so' + (so.length > 4 ? ' dd-so--7' : '') + '">' + so.map(function (s) { return '<div><dt>' + s[0] + '</dt><dd>' + e(s[1]) + '</dd></div>'; }).join('') + '</dl>' +
      '<p class="dd-so__ghi"><span class="nhan-mau">nội dung mẫu</span> Thông tin tham khảo, điều hành Vạn An cập nhật theo mùa.</p>' +

      '<div class="dd-than">' +
        '<nav class="dd-muc" aria-label="Mục lục trang"><p class="dd-muc__tieu">Trong trang này</p><ol>' +
          MUC.map(function (m, i) { return '<li><button type="button" data-muc-den="dd-' + m[0] + '"' + (i === 0 ? ' aria-current="true"' : '') + '><span class="so" aria-hidden="true">' + soMuc[m[0]] + '</span>' + e(m[1]) + '</button></li>'; }).join('') +
          '</ol><div class="dd-muc__hop"><p><strong>Đi theo đoàn?</strong> Lịch trình riêng, báo giá trong 2 giờ.</p><a class="nut nut--cam nut--nho nut--rong" href="#/bao-gia?diem=' + d.slug + '">Nhận báo giá đoàn</a>' + nutChat('nut--vien nut--nho nut--rong') + '</div></nav>' +
        '<div class="dd-noi">' + MUC.map(function (m) { return K[m[0]]; }).join('') + '</div>' +
      '</div>' +
      '<section class="khoi" aria-labelledby="dd-h-cuoi"><div class="mo-loi"><div><h2 id="dd-h-cuoi">Đưa đoàn đi ' + e(d.ten) + '?</h2><p>Gửi số khách và ngày dự kiến. Vạn An gửi 2–3 phương án kèm báo giá trong 2 giờ làm việc.</p></div>' +
        '<div class="mo-loi__nut"><a class="nut nut--cam" href="#/bao-gia?diem=' + d.slug + '">Nhận báo giá đoàn</a>' + nutChat('nut--trang') + '</div></div></section>' +
      '</div>';
    /* Tải danh sách giấy tờ visa thành tệp chữ để gửi cả đoàn */
    var nutTai = $('[data-tai-giay]');
    if (nutTai) nutTai.addEventListener('click', function () {
      var chu = 'Giấy tờ xin visa ' + d.ten + ' (Vạn An Travel)\n\n' + th.visa.giay.map(function (g, i) { return (i + 1) + '. ' + g; }).join('\n') +
        '\n\nThời gian xét: ' + th.visa.xet + '\nNộp hồ sơ: ' + th.visa.nop + '\n';
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([chu], { type: 'text/plain;charset=utf-8' }));
      a.download = 'giay-to-visa-' + d.slug + '.txt';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    document.documentElement.classList.add('co-muc-luc');

    /* Lịch 12 tháng: bấm tháng để xem lý do và chuyến đi trong tháng */
    function veMua(thang) {
      var m = d.mua[thang - 1];
      var chuyen = [];
      tours.forEach(function (t) { t.lich_khoi_hanh.forEach(function (l) { if (+l.ngay.slice(5, 7) === thang && l.ngay >= homNay()) chuyen.push({ t: t, l: l }); }); });
      chuyen.sort(function (a, b) { return a.l.ngay < b.l.ngay ? -1 : 1; });
      $('#mua-ct').innerHTML = '<p class="lich-12__ly"><strong>Tháng ' + thang + ' · ' + MUC_MUA[m.muc] + '.</strong> ' + e(m.ghi_chu) + '.' + (th ? ' Lễ hội: ' + e(th.le[thang]) + '.' : '') + '</p>' +
        (chuyen.length ? '<ul class="lich-12__chuyen">' + chuyen.slice(0, 4).map(function (c) {
          return '<li><span class="so"><b>' + thuCua(c.l.ngay) + ', ' + ngayVN(c.l.ngay, true) + '</b></span><a href="#/tour/' + c.t.id + '">' + e(c.t.ten) + '</a>' + choCon(c.l.con_cho) +
            (c.l.con_cho ? '<a class="nut nut--cam nut--nho" href="#/dat/' + c.t.id + '?ngay=' + c.l.ngay + '">Giữ chỗ</a>' : '') + '</li>';
        }).join('') + '</ul>' : '<p class="lich-12__khong">Tháng này chưa có lịch ghép khách. Đoàn riêng chọn ngày tuỳ ý: <a href="#/bao-gia?diem=' + d.slug + '">xin báo giá đoàn</a>.</p>');
    }
    $$('[data-mua]').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('[data-mua]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        veMua(+b.dataset.mua);
      });
    });
    veMua(THANG_NAY);
    ganMucLuc();
    if (th && th.mo_ta) {
      datMoTa(th.mo_ta);
      var urlTrang = GOC_SEO + '/diem-den/' + d.slug + '/';
      datLd([
        ldCrumb([['Trang chủ', '/'], ['Điểm đến', '/diem-den/'], [th.h1 || d.ten, '/diem-den/' + d.slug + '/']]),
        { '@type': 'TouristDestination', '@id': urlTrang + '#diem-den', name: d.ten, description: th.nhanh, url: urlTrang, image: urlTuyetDoi(d.anh_bia),
          touristType: ['Đoàn doanh nghiệp', 'Gia đình', 'Người đi lần đầu'],
          containsPlace: th.dia_diem.map(function (p) { return { '@type': 'TouristAttraction', name: p.ten, address: { '@type': 'PostalAddress', addressLocality: p.noi, addressCountry: 'JP' } }; }) },
        { '@type': 'WebPage', '@id': urlTrang, url: urlTrang, name: 'Du lịch ' + d.ten + ': mùa đẹp, chi phí, tour · Vạn An Travel', description: th.mo_ta,
          inLanguage: 'vi', dateModified: th.cap_nhat, about: { '@id': urlTrang + '#diem-den' },
          primaryImageOfPage: { '@type': 'ImageObject', url: urlTuyetDoi(d.anh_bia) },
          publisher: { '@type': 'Organization', name: 'Vạn An Travel', url: GOC_SEO + '/' } },
        ldFaq(d.hoi_dap)
      ]);
    }
    return 'Du lịch ' + d.ten + ': mùa đẹp, chi phí, tour · Vạn An Travel';
  }

  /* ---------- Landing khách doanh nghiệp ---------- */
  function trangDn(tham) {
    document.body.classList.add('trang-dn');
    var CD = DN.chuyen_de;
    var uy = DN.uy_tin;
    var dm0 = DN.doan_mau[0];
    var soLieu = uy.so_lieu.map(function (s) { return '<div><strong class="so">' + e(s.so) + '</strong><span>' + e(s.nhan) + '</span></div>'; }).join('');
    var ICON_GIAY = ['khien', 'thu', 'lich', 'nguoi'];
    var giay = uy.giay_to.map(function (g, i) {
      return '<li>' + icon(ICON_GIAY[i] || 'khien') + '<div><strong>' + e(g.ten) + '</strong><span>' + e(g.mo_ta) + '</span>' +
        (i === 0 ? '<a href="' + e(CT.tra_cuu) + '" target="_blank" rel="noopener">Tra cứu giấy phép</a>' : '') + '</div></li>';
    }).join('');
    var tab = CD.map(function (c, i) {
      return '<button type="button" role="tab" id="cd-tab-' + c.id + '" aria-controls="cd-pane" aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? 0 : -1) + '" data-cd-tab="' + c.id + '">' +
        '<span class="so" aria-hidden="true">' + String(i + 1).padStart(2, '0') + '</span><span>' + e(CD_NGAN[c.id] || c.ten) + '<small>' + e(c.quy_mo) + '</small></span></button>';
    }).join('');
    var loc = '<button type="button" class="chip" data-loc-cd="" aria-pressed="true">Tất cả</button>' + CD.map(function (c) { return '<button type="button" class="chip" data-loc-cd="' + c.id + '" aria-pressed="false">' + e(CD_NGAN[c.id]) + '</button>'; }).join('');
    var doanMau = DN.doan_mau.map(function (x) {
      var dd = DIEM_ID[x.diem_den_slug];
      return '<article class="dn-doan__muc"><div class="dn-doan__hinh">' + anh(x.anh, 'Đoàn ' + x.ten_doanh_nghiep + ' tại ' + (dd ? dd.ten : ''), 'anh--43') + '<span class="dn-doan__so"><b class="so">' + x.so_khach + '</b> khách</span></div>' +
        '<h3>' + e(x.ten_doanh_nghiep) + '</h3><p class="meta"><span>' + e(x.nganh) + '</span><span>' + e(x.thoi_gian) + '</span></p>' +
        '<ul class="dn-tag"><li>' + e(CD_NGAN[x.chuyen_de_id] || '') + '</li>' + (dd ? '<li><a href="#/diem-den/' + dd.slug + '">' + e(dd.ten) + '</a></li>' : '') + '</ul>' +
        '<blockquote>' + e(x.ket_qua) + '</blockquote></article>';
    }).join('');
    var qt = VA.quy_trinh_doan.map(function (b) {
      var p = b.split(':');
      return '<li><strong>' + e(p[0]) + '</strong>' + (p[1] ? '<span>' + e(p[1].trim()) + '</span>' : '') + '</li>';
    }).join('');
    var dlDiem = DIEM.map(function (d) { return '<option value="' + e(d.ten) + '">'; }).join('');

    main.innerHTML =
      '<section class="khung dn-dau" aria-labelledby="dn-h1">' +
        '<div class="dn-dau__chu"><p class="dn-nho">Tour doanh nghiệp · MICE · đoàn 30 tới 500 khách</p>' +
          '<h1 id="dn-h1">Chuyến đi của cả công ty,<span>một đầu mối lo trọn</span></h1>' +
          '<p class="dan">Nghỉ mát công đoàn, teambuilding, gala, hội nghị, sự kiện, tour khen thưởng. Vạn An lo xe, khách sạn, sân khấu, hợp đồng và hoá đơn. Bạn chỉ cần duyệt.</p>' +
          '<div class="dn-hua"><svg class="dn-dong-ho" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" class="nen"/><path class="cung" d="M32 4 A28 28 0 0 1 56.25 18"/><line x1="32" y1="32" x2="32" y2="14"/><line x1="32" y1="32" x2="45" y2="24.5" class="kim"/></svg>' +
            '<p><strong>Báo giá trong 2 giờ</strong><span>2–3 phương án, ghi giá từng khoản. Ngoài giờ làm việc thì gửi đầu giờ hôm sau.</span></p></div>' +
          '<div class="dn-dau__nut"><button type="button" class="nut nut--cam" data-toi="dn-form">Nhận báo giá trong 2 giờ</button>' + nutChat('nut--vien') + '</div>' +
        '</div>' +
        '<figure class="dn-dau__anh">' + anh(ANH_DOAN.khach, 'Đoàn khách doanh nghiệp chơi trò chơi tập thể trên bãi biển', 'anh--43') +
          '<figcaption><b class="so">' + dm0.so_khach + ' khách</b><span>' + e(dm0.ten_doanh_nghiep) + ' · ' + e(DIEM_ID[dm0.diem_den_slug].ten) + '</span><span class="nhan-mau">ảnh, tên mẫu</span></figcaption></figure>' +
      '</section>' +

      '<section class="khung dn-uy" aria-label="Vì sao doanh nghiệp tin Vạn An">' +
        '<div class="dn-so">' + soLieu + '</div>' +
        '<div class="dn-uy__duoi"><div><h2 class="dn-uy__tieu">Doanh nghiệp đã đi cùng Vạn An</h2><ul class="logo-tuong">' + VA.khach_doanh_nghiep.map(function (k) { return '<li>' + e(k) + '</li>'; }).join('') + '</ul><p class="logo-tuong__ghi">Tên khách hàng và số liệu là mẫu, chờ số thật từ phòng điều hành.</p></div>' +
        '<div><h2 class="dn-uy__tieu">Giấy tờ đầy đủ cho phòng kế toán</h2><ul class="dn-giay">' + giay + '</ul></div></div>' +
      '</section>' +

      '<section class="khoi khoi--xanh" aria-labelledby="dn-h-cd"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="dn-h-cd">Sáu loại chương trình cho doanh nghiệp</h2><p>Bấm từng loại để xem gồm gì, quy mô, giá tham khảo và một chương trình mẫu theo giờ.</p></div></div>' +
        '<div class="dn-cd"><div class="dn-cd__tab" role="tablist" aria-label="Loại chương trình" aria-orientation="vertical">' + tab + '</div>' +
        '<div class="dn-cd__pane" role="tabpanel" id="cd-pane" tabindex="0"></div></div>' +
      '</div></section>' +

      '<section class="khoi" aria-labelledby="dn-h-tra"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="dn-h-tra">Tra cứu điểm đến cho đoàn</h2><p>Chọn loại chương trình để lọc. Mỗi điểm đến ghi sức chứa hội trường và nơi tổ chức gala.</p></div></div>' +
        '<div class="dn-tra__loc" role="group" aria-label="Lọc theo loại chương trình">' + loc + '</div>' +
        '<p class="dn-tra__dem" id="dn-tra-dem" aria-live="polite"></p><div id="dn-tra-kq" class="dn-tra"></div>' +
      '</div></section>' +

      '<section class="khoi khoi--xam" aria-labelledby="dn-h-doan"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="dn-h-doan">Đoàn Vạn An đã làm</h2><p>Số khách, nơi đi và nhận xét của người phụ trách đoàn. <span class="nhan-mau">nội dung mẫu</span></p></div><a class="lien-ket" href="#/doan-da-di">Xem ' + dsDoan().length + ' đoàn đã đi' + icon('phai') + '</a></div>' +
        '<div class="dn-doan" tabindex="0" aria-label="Các đoàn đã làm">' + doanMau + '</div>' +
      '</div></section>' +

      '<section class="khoi" aria-labelledby="dn-h-qt"><div class="khung">' +
        '<div class="khoi__dau"><div><h2 id="dn-h-qt">Năm bước từ yêu cầu tới quyết toán</h2><p>Mỗi đoàn có một điều hành phụ trách từ đầu tới cuối.</p></div></div>' +
        '<ol class="quy-trinh" id="quy-trinh">' + qt + '</ol>' +
      '</div></section>' +

      '<section class="khoi khoi--xam" aria-labelledby="dn-h-hd"><div class="khung dn-hd">' +
        '<div><h2 id="dn-h-hd">Câu hỏi phòng nhân sự hay hỏi</h2><p>Hợp đồng, tạm ứng, hoá đơn, bảo hiểm, đổi số khách. Chưa thấy câu của bạn thì hỏi thẳng điều hành.</p>' + nutChat('nut--xanh') + '</div>' +
        hoiDap(DN.hoi_dap) +
      '</div></section>' +

      '<section class="khoi dn-form-khoi" id="dn-form" aria-labelledby="dn-h-form" tabindex="-1"><div class="khung dn-form">' +
        '<div><h2 id="dn-h-form">Nhận báo giá trong 2 giờ</h2><p class="dan">Sáu ô, chưa tới một phút. Điều hành gọi lại để hỏi thêm rồi gửi phương án.</p>' +
        '<form id="form-dn" novalidate>' +
          '<fieldset class="truong dn-form__cd"><legend class="nhan-o">Loại chương trình <span class="bat" aria-hidden="true">*</span></legend><div class="ngan-sach">' +
            CD.map(function (c, i) { return '<label><input type="radio" name="dn-cd" id="dn-cd-' + i + '" value="' + c.id + '"><span>' + e(CD_NGAN[c.id]) + '</span></label>'; }).join('') +
          '</div><p class="loi" id="dn-cd-loi" role="alert"></p></fieldset>' +
          '<div class="hai-cot">' +
            truong('dn-so', 'Số khách', oNhap('dn-so', 'number', 'inputmode="numeric" min="10" max="2000" required data-loi-trong="Nhập số khách dự kiến." data-loi-min="Đoàn từ 10 khách. Ít hơn thì đặt tour ghép."'), true) +
            truong('dn-ngay', 'Ngày dự kiến', oNhap('dn-ngay', 'date', 'required min="' + homNay() + '" data-loi-trong="Chọn ngày dự kiến."'), true) +
          '</div>' +
          truong('dn-diem', 'Điểm đến muốn đi', oNhap('dn-diem', 'text', 'list="dn-ds-diem" autocomplete="off" placeholder="Ví dụ: Sầm Sơn, Hạ Long, chưa chọn"') + '<datalist id="dn-ds-diem">' + dlDiem + '</datalist>', false) +
          '<div class="hai-cot">' +
            truong('dn-ten', 'Họ tên', oNhap('dn-ten', 'text', 'required autocomplete="name" data-loi-trong="Nhập họ tên người liên hệ."'), true) +
            truong('dn-dt', 'Điện thoại', oNhap('dn-dt', 'tel', 'required autocomplete="tel" inputmode="tel" data-loi-trong="Nhập số điện thoại để Vạn An gọi lại."'), true) +
          '</div>' +
          truong('dn-cty', 'Công ty', oNhap('dn-cty', 'text', 'autocomplete="organization"'), false) +
          '<button class="nut nut--cam dn-form__gui" type="submit">Gửi yêu cầu báo giá</button>' +
        '</form></div>' +
        '<aside class="dn-form__ben"><h3>Trong 2 giờ, bạn nhận được</h3><ol><li>2–3 phương án lịch trình theo ngân sách</li><li>Báo giá từng khoản: xe, phòng, ăn, sân khấu</li><li>Tên và số máy của điều hành phụ trách đoàn</li></ol>' +
          '<p>Cần gấp hơn? Nhắn hoặc gọi thẳng điều hành.</p><div class="dn-form__nut">' + nutChat('nut--trang nut--nho') + nutZalo('nut--xanh nut--nho') + nutGoi('nut--vien-trang nut--nho', 'Gọi') + '</div>' +
          '<p class="dn-form__gp">' + icon('khien') + '<span>' + giayPhepHtml() + '</span></p></aside>' +
      '</div></section>';

    /* Sáu chuyên đề: tab dọc, phím mũi tên đổi tab */
    function veCd(id) {
      var c = CD.filter(function (x) { return x.id === id; })[0];
      $$('[data-cd-tab]').forEach(function (b) { var on = b.dataset.cdTab === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
      var pane = $('#cd-pane');
      pane.setAttribute('aria-labelledby', 'cd-tab-' + id);
      pane.innerHTML = '<div class="dn-cd__hinh">' + anh(c.anh, c.ten, 'anh--43') +
          '<dl class="dn-cd__so"><div><dt>Quy mô</dt><dd>' + e(c.quy_mo) + '</dd></div><div><dt>Giá tham khảo</dt><dd class="gia">' + e(c.gia_tham_khao) + '</dd></div></dl></div>' +
        '<div class="dn-cd__chu"><h3>' + e(c.ten) + '</h3><p>' + e(c.mo_ta) + '</p>' +
          '<h4>Gồm những gì</h4><ul class="dn-cd__gom">' + c.bao_gom.map(function (b) { return '<li>' + icon('dung') + '<span>' + e(b) + '</span></li>'; }).join('') + '</ul>' +
          '<h4>Chương trình mẫu theo giờ</h4><ol class="dn-gio">' + c.chuong_trinh_mau.map(function (g) { return '<li><span class="so">' + e(g.gio) + '</span><span>' + e(g.viec) + '</span></li>'; }).join('') + '</ol>' +
          '<div class="dn-cd__nut"><button type="button" class="nut nut--cam" data-toi="dn-form" data-chon-cd="' + c.id + '">Báo giá ' + e((CD_NGAN[c.id] || '').toLowerCase()) + '</button><span class="ghi">Giá và chương trình là mẫu</span></div></div>';
      ganHieuUng(pane);
    }
    var tabs = $$('[data-cd-tab]');
    tabs.forEach(function (b, i) {
      b.addEventListener('click', function () { veCd(b.dataset.cdTab); });
      b.addEventListener('keydown', function (ev) {
        var k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key];
        if (ev.key === 'Home') k = -i; if (ev.key === 'End') k = tabs.length - 1 - i;
        if (k === undefined) return;
        ev.preventDefault();
        var n = tabs[(i + k + tabs.length) % tabs.length];
        n.focus(); veCd(n.dataset.cdTab);
      });
    });
    /* ?cd=<mã> từ băng rôn trang chủ: mở đúng loại chương trình rồi cuộn tới khối đó */
    var cdChon = CD.filter(function (c) { return tham && c.id === tham.get('cd'); })[0];
    veCd(cdChon ? cdChon.id : CD[0].id);
    if (cdChon) setTimeout(function () { var kh = document.getElementById('dn-h-cd'); if (kh) kh.scrollIntoView({ behavior: "auto", block: "start" }); }, 0);

    /* Tra cứu điểm đến theo chuyên đề */
    var locCd = '';
    function veTra() {
      $$('[data-loc-cd]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.locCd === locCd)); });
      var ds = DIEM.filter(function (d) { return !locCd || d.doan.phu_hop.indexOf(locCd) >= 0; })
        .sort(function (a, b) { return (a.nuoc_ngoai - b.nuoc_ngoai) || (THU_TU_DIEM.indexOf(a.slug) - THU_TU_DIEM.indexOf(b.slug)); });
      $('#dn-tra-dem').textContent = ds.length + ' điểm đến' + (locCd ? ' hợp ' + CD_NGAN[locCd].toLowerCase() : '');
      $('#dn-tra-kq').innerHTML = ds.map(function (d) {
        return '<article class="dn-dd"><a class="dn-dd__anh" href="#/diem-den/' + d.slug + '" tabindex="-1" aria-hidden="true">' + anh(d.anh_bia, '', 'anh--43') + '</a>' +
          '<div class="dn-dd__ten"><h3><a href="#/diem-den/' + d.slug + '">' + e(d.ten) + '</a></h3><p class="meta"><span>' + (d.nuoc_ngoai ? 'Nước ngoài' : 'Trong nước') + '</span><span>' + tourCuaDiem(d).length + ' tour</span></p>' +
            '<ul class="dn-tag">' + d.doan.phu_hop.map(function (c) { return '<li' + (c === locCd ? ' class="chon"' : '') + '>' + e(CD_NGAN[c]) + '</li>'; }).join('') + '</ul></div>' +
          '<dl class="dn-dd__tt"><div><dt>Hội trường</dt><dd>' + e(d.doan.suc_chua_hoi_truong) + '</dd></div><div><dt>Nơi tổ chức gala</dt><dd>' + d.doan.dia_diem_gala.map(e).join(' · ') + '</dd></div><div class="dn-dd__ghi"><dt>Lưu ý cho đoàn</dt><dd>' + e(d.doan.ghi_chu_doan) + '</dd></div></dl>' +
          '<a class="lien-ket dn-dd__xem" href="#/diem-den/' + d.slug + '">Xem điểm đến' + icon('phai') + '</a></article>';
      }).join('');
      ganHieuUng($('#dn-tra-kq'));
    }
    $$('[data-loc-cd]').forEach(function (b) { b.addEventListener('click', function () { locCd = b.dataset.locCd; veTra(); }); });
    veTra();

    /* Quy trình vẽ dần khi cuộn tới */
    var q = $('#quy-trinh');
    if (!giamCD && 'IntersectionObserver' in window) {
      q.classList.add('cho');
      var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { q.classList.remove('cho'); io.disconnect(); } }); }, { threshold: 0.3 });
      io.observe(q);
    }

    /* Khi form đang trên màn hình thì ẩn thanh nút dưới đáy, không che nút gửi */
    var khoiForm = $('#dn-form');
    if ('IntersectionObserver' in window) {
      var ioF = new IntersectionObserver(function (es) {
        es.forEach(function (en) { if (document.body.contains(khoiForm)) document.body.classList.toggle('form-dang-xem', en.isIntersecting); });
      }, { threshold: 0.15 });
      ioF.observe(khoiForm);
    }

    /* Form báo giá ngắn: dùng chung cách kiểm và trang "đã gửi" với form báo giá đoàn */
    var f = $('#form-dn');
    $$('input.o', f).forEach(function (o) { o.addEventListener('blur', function () { kiemTruong(o); }); });
    function kiemCd() {
      var ok = !!$('input[name="dn-cd"]:checked', f);
      var p = $('#dn-cd-loi'); p.textContent = ok ? '' : 'Chọn một loại chương trình.'; p.classList.toggle('hien-loi', !ok);
      return ok;
    }
    $$('input[name="dn-cd"]', f).forEach(function (r) { r.addEventListener('change', kiemCd); });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var dau = null;
      if (!kiemCd()) dau = $('#dn-cd-0');
      $$('input.o[required]', f).forEach(function (o) { if (!kiemTruong(o) && !dau) dau = o; });
      if (dau) { dau.focus(); return; }
      var cd = $('input[name="dn-cd"]:checked', f).value;
      luuBaoGia({ so: $('#dn-so').value, ngay: $('#dn-ngay').value, cd: CD_NGAN[cd], diem: $('#dn-diem').value.trim(), ten: $('#dn-ten').value.trim(), dt: $('#dn-dt').value, cty: $('#dn-cty').value.trim() });
    });
    return 'Tour doanh nghiệp, MICE: báo giá trong 2 giờ · Vạn An Travel';
  }

  function theDanhGia(d) {
    var t = TOUR_ID[d.tour_id];
    return '<article class="dg-the"><div class="dg-the__dau"><a href="#/tour/' + t.id + '">' + e(t.ten) + '</a>' +
      '<span class="sao-dong">' + icon('sao') + '<b>' + soThap(d.diem) + '</b></span></div>' +
      '<div class="dg-the__than"><p class="loi">“' + e(d.noi_dung) + '”</p>' +
      '<div class="dg-the__ai"><strong>' + e(d.ten) + '</strong><span>' + e(d.vai) + '</span><span>' + ngayVN(d.ngay, true) + ' · ' + (d.khach_doan ? 'Khách đoàn' : 'Khách lẻ') + '</span></div></div></article>';
  }

  /* ---------- Danh sách tour ---------- */
  var KHOANG_GIA = [['duoi-2', '<2tr', 'Dưới 2 triệu', 0, 2e6], ['2-5', '2–5tr', '2 tới 5 triệu', 2e6, 5e6], ['5-10', '5–10tr', '5 tới 10 triệu', 5e6, 1e7], ['tren-10', '>10tr', 'Trên 10 triệu', 1e7, 1e12]];
  /* Số ngày lấy từ số đầu của thoi_gian ("3 ngày 2 đêm" ra 3) */
  var SO_NGAY = [['1', '1N', '1 ngày', 1, 1], ['2', '2N1Đ', '2 ngày 1 đêm', 2, 2], ['3', '3N2Đ', '3 ngày 2 đêm', 3, 3], ['4-6', '4–6N', '4 tới 6 ngày', 4, 6]];
  function soNgayTour(t) { return parseInt(t.thoi_gian, 10) || 1; }
  function trangDsTour(tham) {
    var st = { loai: tham.get('loai') || '', kieu: tham.get('kieu') || '', diem: tham.get('diem') || '', q: tham.get('q') || '', thang: tham.get('thang') || '', ngay: tham.get('ngay') || '', gia: tham.get('gia') || '', sap: tham.get('sap') || 'goi-y' };
    if (st.diem && !TEN_DIEM[st.diem]) st.diem = '';
    /* Nhóm nút một dòng: chữ ngắn trên nút, chữ đủ đọc cho máy đọc màn hình */
    function nhomNut(legend, ma, ds) {
      return '<fieldset class="loc__nhom"><legend>' + legend + '</legend><div class="loc__chip loc__chip--4">' +
        ds.map(function (x) { return '<button type="button" class="chip" data-loc-' + ma + '="' + x[0] + '" aria-label="' + e(x[2]) + '">' + e(x[1]) + '</button>'; }).join('') + '</div></fieldset>';
    }
    var thangNut = THANG.map(function (m) { var p = m.split('-'); return [m, 'T' + (+p[1]) + (p[0] === THANG[0].slice(0, 4) ? '' : '/' + p[0].slice(2)), nhanThang(m)]; });
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Tour']]) +
      '<div class="ds-dau"><h1 id="ds-tieu-de">Tour du lịch</h1></div>' +
      '<div class="ds-than">' +
        '<aside class="loc" id="loc" aria-label="Bộ lọc tour">' +
          '<button type="button" class="loc__dong-mo" aria-expanded="false" aria-controls="loc-ruot">' + '<span style="display:inline-flex;gap:8px;align-items:center">' + icon('loc') + 'Bộ lọc</span><span id="loc-dem" class="the-nhan"></span></button>' +
          '<div class="loc__ruot" id="loc-ruot">' +
            '<div class="loc__nhom"><form class="loc__tim" id="loc-tim-form" role="search" novalidate><label class="loc__nhan" for="loc-tim">Đi đâu</label>' +
              '<div class="tim-gon__o">' + icon('tim') +
                '<input class="o loc__tim-o" id="loc-tim" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="loc-tim-gy" autocomplete="off" placeholder="Sầm Sơn, Hạ Long…">' +
                '<ul class="tim-gon__goi-y" id="loc-tim-gy" role="listbox" aria-label="Gợi ý điểm đến và tour" hidden></ul>' +
              '</div></form></div>' +
            nhomNut('Tháng khởi hành', 'thang', thangNut) +
            nhomNut('Số ngày', 'ngay', SO_NGAY) +
            nhomNut('Ngân sách mỗi khách', 'gia', KHOANG_GIA) +
            '<div class="loc__nhom loc__cuoi"><details class="loc__them" id="loc-them"><summary>' + icon('loc') + 'Thêm bộ lọc<span id="loc-them-dem"></span></summary>' +
              '<fieldset><legend>Cách đi</legend><div class="loc__chip">' + [['ghep', 'Ghép đoàn'], ['doan', 'Đoàn riêng']].map(function (x) { return '<button type="button" class="chip" data-kieu="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></fieldset>' +
              '<fieldset><legend>Phạm vi</legend><div class="loc__chip">' + [['trong-nuoc', 'Trong nước'], ['quoc-te', 'Quốc tế']].map(function (x) { return '<button type="button" class="chip" data-loai="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></fieldset>' +
            '</details><button type="button" class="lien-ket loc__xoa" id="loc-xoa">Xoá bộ lọc</button></div>' +
          '</div>' +
        '</aside>' +
        '<div>' +
          '<div class="ds-ket"><p id="ds-dem" aria-live="polite"></p><div><label class="an" for="ds-sap">Sắp xếp</label><select class="o" id="ds-sap"><option value="goi-y">Gợi ý của Vạn An</option><option value="ngay">Khởi hành sớm nhất</option><option value="gia-tang">Giá thấp tới cao</option><option value="gia-giam">Giá cao tới thấp</option></select></div></div>' +
          '<div id="ds-cn"></div>' +
          '<div id="ds-kq"></div>' +
        '</div>' +
      '</div></div>';

    function loc() {
      return TOUR.filter(function (t) {
        if (st.loai === 'trong-nuoc' && t.nuoc_ngoai) return false;
        if (st.loai === 'quoc-te' && !t.nuoc_ngoai) return false;
        if (st.kieu && t.loai !== st.kieu) return false;
        if (st.diem && t.diem_den_slug !== st.diem) return false;
        if (st.q && khongDau(t.ten + ' ' + t.diem_den).indexOf(khongDau(st.q)) < 0) return false;
        if (st.ngay) { var n = SO_NGAY.filter(function (k) { return k[0] === st.ngay; })[0], d = soNgayTour(t); if (n && (d < n[3] || d > n[4])) return false; }
        if (st.thang && !t.lich_khoi_hanh.some(function (l) { return l.ngay.slice(0, 7) === st.thang; })) return false;
        if (st.gia) { var g = KHOANG_GIA.filter(function (k) { return k[0] === st.gia; })[0]; if (g && (t.gia_tu < g[3] || t.gia_tu >= g[4])) return false; }
        return true;
      }).sort(function (a, b) {
        if (st.sap === 'gia-tang') return a.gia_tu - b.gia_tu;
        if (st.sap === 'gia-giam') return b.gia_tu - a.gia_tu;
        if (st.sap === 'ngay') { var x = (lichCon(a)[0] || { ngay: '9' }).ngay, y = (lichCon(b)[0] || { ngay: '9' }).ngay; return x < y ? -1 : x > y ? 1 : 0; }
        return THU_TU_DIEM.indexOf(a.diem_den_slug) - THU_TU_DIEM.indexOf(b.diem_den_slug);
      });
    }
    function theHang(t) {
      var ngay = t.lich_khoi_hanh.filter(function (l) { return !st.thang || l.ngay.slice(0, 7) === st.thang; }).slice(0, 4).map(function (l) {
        return l.con_cho ? '<a href="#/dat/' + t.id + '?ngay=' + l.ngay + '" aria-label="Giữ chỗ ngày ' + ngayVN(l.ngay, true) + ', còn ' + l.con_cho + ' chỗ">' + ngayVN(l.ngay) + '</a>'
          : '<a class="het" aria-label="Ngày ' + ngayVN(l.ngay, true) + ' hết chỗ" tabindex="-1" aria-disabled="true">' + ngayVN(l.ngay) + '</a>';
      }).join('');
      return '<article class="the-hang"><a class="anh-phong" href="#/tour/' + t.id + '" tabindex="-1" aria-hidden="true">' + anh(t.anh[0], '') + '</a>' +
        '<div class="the-hang__than"><h2><a href="#/tour/' + t.id + '">' + e(t.ten) + '</a></h2>' +
          '<div class="the-hang__tt">' + saoDong(t) +
            '<div class="the-tour__dong">' + icon('gio') + '<span>' + e(t.thoi_gian) + ' · ' + e(t.phuong_tien || 'Xe ô tô') + '</span></div>' +
            '<div class="the-tour__dong">' + icon('ghim') + '<span>Đi từ ' + e(t.khoi_hanh) + ' · ' + e(t.diem_den) + '</span></div>' +
            '<div class="the-hang__ngay">' + icon('lich') + '<span>Khởi hành:</span>' + ngay + '</div>' +
          '</div>' +
          '<div class="the-hang__gia"><div>' + nhanLoai(t) + '</div><span class="gia"><small>từ </small>' + tien(t.gia_tu) + '</span><a class="nut nut--xanh nut--nho" href="#/tour/' + t.id + '">Xem chi tiết</a></div>' +
        '</div></article>';
    }
    function capNhat(ghi) {
      var kq = loc();
      $$('[data-loai]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.loai === st.loai)); });
      $$('[data-kieu]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.kieu === st.kieu)); });
      $$('[data-loc-thang]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.locThang === st.thang)); });
      $$('[data-loc-ngay]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.locNgay === st.ngay)); });
      $$('[data-loc-gia]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.locGia === st.gia)); });
      if (document.activeElement !== $('#loc-tim')) $('#loc-tim').value = st.diem ? TEN_DIEM[st.diem] : st.q;
      $('#ds-sap').value = st.sap;
      var tieu = 'Tour du lịch' + (st.diem ? ' ' + TEN_DIEM[st.diem] : st.loai === 'quoc-te' ? ' quốc tế' : st.loai === 'trong-nuoc' ? ' trong nước' : '');
      $('#ds-tieu-de').textContent = tieu;
      var demThem = [st.kieu, st.loai].filter(Boolean).length;
      var dem = [st.diem || st.q, st.thang, st.ngay, st.gia].filter(Boolean).length + demThem;
      $('#loc-dem').textContent = dem ? dem + ' đang chọn' : '';
      $('#loc-them-dem').textContent = demThem ? ' (' + demThem + ')' : '';
      if (demThem) $('#loc-them').open = true;
      $('#ds-dem').innerHTML = '<b>' + kq.length + '</b> tour phù hợp' + (st.thang ? ', có ngày đi trong ' + nhanThang(st.thang).toLowerCase() : '');
      /* Điểm có trang giới thiệu thì mời đọc cẩm nang điểm đến ở đầu danh sách */
      var dd = st.diem && DIEM_ID[st.diem];
      $('#ds-cn').innerHTML = dd ? '<a class="ds-cn" href="#/diem-den/' + st.diem + '">' + icon('ghim') + '<span><small>Cẩm nang điểm đến</small><strong>Tìm hiểu về ' + e(dd.ten) + '</strong><span>Mùa đẹp, chi phí, kinh nghiệm, khách sạn</span></span>' + icon('phai') + '</a>' : '';
      var doan = st.kieu === 'doan' ? '<div class="luu-y" style="margin:0 0 16px;background:var(--xanh-nen);border-color:var(--vien)">' + icon('nguoi') + '<p><strong>Đoàn riêng chọn được ngày bất kỳ.</strong> Các tour dưới đây là lịch trình mẫu cho đoàn. <a href="#/bao-gia">Gửi số khách và ngày đi để nhận báo giá</a>.</p></div>' : '';
      $('#ds-kq').innerHTML = doan + (kq.length ? kq.map(theHang).join('') : formRong());
      var x2 = $('#loc-xoa-2'); if (x2) x2.addEventListener('click', xoa);
      var fr = $('#rong-form'); if (fr) fr.addEventListener('submit', guiRong);
      ganHieuUng($('#ds-kq'));
      if (ghi) {
        var q = Object.keys(st).filter(function (k) { return st[k] && !(k === 'sap' && st[k] === 'goi-y'); }).map(function (k) { return k + '=' + encodeURIComponent(st[k]); }).join('&');
        history.replaceState(null, '', '#/tour' + (q ? '?' + q : ''));
      }
      document.title = tieu + ' · Vạn An Travel';
    }
    /* Lọc ra 0 tour: form ngắn điền sẵn điểm và tháng vừa lọc, gửi qua luồng báo giá đoàn */
    function formRong() {
      var diemGo = st.diem ? TEN_DIEM[st.diem] : st.q;
      return '<form class="rong-form" id="rong-form" novalidate>' +
        '<h2>Chưa có tour đúng ý</h2><p>Gửi yêu cầu, Vạn An gọi lại trong 2 giờ làm việc với lịch trình hợp với đoàn.</p>' +
        '<div class="rong-form__luoi">' +
          truong('rf-diem', 'Muốn đi đâu', oNhap('rf-diem', 'text', 'value="' + e(diemGo || '') + '"')) +
          truong('rf-thang', 'Tháng đi', oNhap('rf-thang', 'text', 'value="' + e(st.thang ? nhanThang(st.thang) : '') + '"')) +
          truong('rf-so', 'Số khách', oNhap('rf-so', 'number', 'min="1" inputmode="numeric"')) +
          truong('rf-ten', 'Họ tên', oNhap('rf-ten', 'text', 'autocomplete="name"'), true) +
          truong('rf-dt', 'Số điện thoại', oNhap('rf-dt', 'tel', 'autocomplete="tel" inputmode="tel"'), true) +
        '</div>' +
        '<div class="rong-form__nut"><button class="nut nut--cam" type="submit">Gửi yêu cầu</button><button type="button" class="lien-ket" id="loc-xoa-2">Xoá bộ lọc</button></div>' +
      '</form>';
    }
    function guiRong(ev) {
      ev.preventDefault();
      var ten = $('#rf-ten').value.trim(), dt = $('#rf-dt').value.replace(/\D/g, ''), ok = true;
      function baoLoi(id, loi) { $('#' + id + '-loi').textContent = loi; $('#' + id + '-loi').classList.toggle('hien-loi', !!loi); $('#' + id).setAttribute('aria-invalid', String(!!loi)); return !loi; }
      var tenOk = baoLoi('rf-ten', ten ? '' : 'Nhập họ tên để nhân viên xưng hô.');
      var dtOk = baoLoi('rf-dt', dt.length >= 9 && dt.length <= 11 ? '' : 'Số điện thoại cần 9 tới 11 chữ số.');
      if (!tenOk) { ok = false; $('#rf-ten').focus(); } else if (!dtOk) { ok = false; $('#rf-dt').focus(); }
      if (!ok) return;
      luuBaoGia({ ten: ten, dt: dt, so: $('#rf-so').value, ngay: $('#rf-thang').value, diem: $('#rf-diem').value.trim(), ghi: 'Gửi từ trang Tour, bộ lọc không ra tour' });
    }
    function xoa() { st.diem = ''; st.q = ''; st.thang = ''; st.ngay = ''; st.gia = ''; st.kieu = ''; st.loai = ''; capNhat(true); }
    $$('[data-loai]').forEach(function (b) { b.addEventListener('click', function () { st.loai = st.loai === b.dataset.loai ? '' : b.dataset.loai; if (st.diem && st.loai) { var t = TOUR.filter(function (x) { return x.diem_den_slug === st.diem; })[0]; if (t && (st.loai === 'quoc-te') !== t.nuoc_ngoai) st.diem = ''; } capNhat(true); }); });
    $$('[data-kieu]').forEach(function (b) { b.addEventListener('click', function () { st.kieu = st.kieu === b.dataset.kieu ? '' : b.dataset.kieu; capNhat(true); }); });
    [['thang', 'locThang'], ['ngay', 'locNgay'], ['gia', 'locGia']].forEach(function (x) {
      $$('[data-loc-' + x[0] + ']').forEach(function (b) { b.addEventListener('click', function () { st[x[0]] = st[x[0]] === b.dataset[x[1]] ? '' : b.dataset[x[1]]; capNhat(true); }); });
    });
    /* Ô Đi đâu: chọn điểm thì lọc ngay tại trang, giữ các bộ lọc khác; gõ chữ không khớp điểm nào thì lọc theo tên tour */
    ganTim($('#loc-tim'), $('#loc-tim-gy'), $('#loc-tim-form'), function (m, chu) {
      if (m) { st.diem = m.slug; st.q = ''; } else { st.diem = ''; st.q = chu; }
      $('#loc-tim').blur();
      capNhat(true);
    });
    $('#ds-sap').addEventListener('change', function () { st.sap = this.value; capNhat(true); });
    $('#loc-xoa').addEventListener('click', xoa);
    var dm = $('.loc__dong-mo');
    dm.addEventListener('click', function () { var mo = $('#loc').classList.toggle('mo'); dm.setAttribute('aria-expanded', String(mo)); });
    capNhat(false);
    return null;
  }

  /* ---------- Chi tiết tour ---------- */
  function trangCtTour(id) {
    var t = TOUR_ID[id];
    if (!t) return trang404();
    var conCho = lichCon(t);
    var ngayChon = conCho[0] ? conCho[0].ngay : '';
    var lienQuan = TOUR.filter(function (x) { return x.id !== t.id && x.diem_den_slug === t.diem_den_slug; })
      .concat(TOUR.filter(function (x) { return x.id !== t.id && x.diem_den_slug !== t.diem_den_slug && x.nuoc_ngoai === t.nuoc_ngoai; })
        .sort(function (a, b) { return Math.abs(THU_TU_DIEM.indexOf(a.diem_den_slug) - THU_TU_DIEM.indexOf(t.diem_den_slug)) - Math.abs(THU_TU_DIEM.indexOf(b.diem_den_slug) - THU_TU_DIEM.indexOf(t.diem_den_slug)); }))
      .slice(0, 4);
    var dg = DANH_GIA.filter(function (d) { return d.tour_id === t.id; });
    if (dg.length < 2) dg = dg.concat(DANH_GIA.filter(function (d) { return d.tour_id !== t.id && TOUR_ID[d.tour_id].nuoc_ngoai === t.nuoc_ngoai; }).slice(0, 2 - dg.length));
    var ks = t.khach_san.map(function (k) { return KS_ID[k]; }).filter(Boolean);

    var anhNho = t.anh.slice(0, 5).map(function (a, i) {
      return '<button type="button" data-anh="' + i + '" aria-label="Xem ảnh ' + (i + 1) + '"' + (i === 0 ? ' aria-current="true"' : '') + '>' + anh(a, '', 'anh--43') + '</button>';
    }).join('');
    var ngayO = t.lich_khoi_hanh.map(function (l) {
      return '<button type="button" class="ngay-o" data-ngay="' + l.ngay + '" aria-pressed="' + (l.ngay === ngayChon) + '"' + (l.con_cho ? '' : ' disabled') + ' aria-label="' + ngayVN(l.ngay, true) + ', ' + (l.con_cho ? 'còn ' + l.con_cho + ' chỗ' : 'hết chỗ') + '">' +
        '<strong>' + ngayVN(l.ngay) + '</strong><span class="' + (l.con_cho === 0 ? 'cho-con--het' : l.con_cho <= 4 ? 'cho-con--it' : 'cho-con--nhieu') + '">' + (l.con_cho ? 'còn ' + l.con_cho : 'hết chỗ') + '</span></button>';
    }).join('');
    var lt = t.ngay.map(function (n, i) {
      var k = n.khach_san && KS_ID[n.khach_san];
      return '<li class="lt-ngay"><span class="lt-ngay__cham" aria-hidden="true">' + n.so + '</span><details' + (i < 1 ? ' open' : '') + '><summary><span>Ngày ' + n.so + ' · ' + e(n.ten) + (n.bua ? ' <small style="font-weight:500;color:var(--phu)">(' + e(n.bua) + ')</small>' : '') + '</span>' + icon('xuong') + '</summary>' +
        '<ul>' + n.muc.map(function (m, j) {
          return '<li>' + e(m).replace(/^((?:\d{1,2}h\d{0,2}|\d{1,2}:\d{2}|Sáng|Trưa|Chiều|Tối|Đêm)[^:]{0,14}:)/, '<b>$1</b>') + '</li>' + (j + 1 === n.anh.sau_muc ? anhNgay(n.anh) : '');
        }).join('') + (n.anh.sau_muc > n.muc.length ? anhNgay(n.anh) : '') + '</ul>' +
        (k ? '<a class="lt-ks" href="#/khach-san/' + k.id + '">' + icon('giuong') + 'Nghỉ đêm: ' + e(k.ten) + ', ' + k.sao + ' sao</a>' : '') +
        '</details></li>';
    }).join('');
    var bangLich = '<table class="bang"><thead><tr><th scope="col">Ngày khởi hành</th><th scope="col">Chỗ</th><th scope="col" class="phai">Người lớn</th><th scope="col" class="phai">Trẻ em 2–11 tuổi</th><th scope="col"><span class="an">Giữ chỗ</span></th></tr></thead><tbody>' +
      t.lich_khoi_hanh.map(function (l) {
        return '<tr><td class="ngay so c-ten">' + thuCua(l.ngay) + ', ' + ngayVN(l.ngay, true) + '</td><td>' + choCon(l.con_cho, l.tong_cho) + '</td><td class="phai"><span class="gia">' + tien(l.gia) + '</span></td><td class="phai so"><span class="nhan-dt">Trẻ em </span>' + tien(Math.round(l.gia * 0.7 / 1000) * 1000) + '</td>' +
          '<td class="c-nut phai">' + (l.con_cho ? '<a class="nut nut--cam nut--nho" href="#/dat/' + t.id + '?ngay=' + l.ngay + '">Giữ chỗ</a>' : '<a class="lien-ket" href="#/bao-gia?tour=' + t.id + '">Hỏi ngày khác</a>') + '</td></tr>';
      }).join('') + '</tbody></table>';

    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], [t.nuoc_ngoai ? 'Tour quốc tế' : 'Tour trong nước', '#/tour?loai=' + (t.nuoc_ngoai ? 'quoc-te' : 'trong-nuoc')], [t.diem_den, '#/tour?diem=' + t.diem_den_slug], [t.ten]]) +
      '<div class="ct-luoi ct-khung">' +
        '<div class="ct-dau" style="grid-area:dau"><h1>' + e(t.ten) + '</h1>' +
          '<div class="ct-meta">' + nhanLoai(t) + saoDong(t) + '<span>' + icon('ghim') + 'Đi từ ' + e(t.khoi_hanh) + '</span><span>' + icon('xe') + e(t.phuong_tien || 'Xe ô tô') + '</span><span>' + icon('gio') + e(t.thoi_gian) + '</span></div></div>' +
        '<div class="bo-anh" style="grid-area:anh"><div class="bo-anh__lon" id="anh-lon">' + anh(t.anh[0], t.ten, 'anh--rong') + '</div><div class="bo-anh__nho">' + anhNho + '</div></div>' +
        '<aside style="grid-area:hop" class="hop-dat-o"><div class="hop-dat" aria-labelledby="h-hop">' +
          '<div class="hop-dat__gia"><p id="h-hop">Giá người lớn từ</p><strong>' + tien(t.gia_tu) + '</strong><small> /khách</small><p>Trẻ em từ ' + tien(t.gia_tre_em) + '</p></div>' +
          '<div class="hop-dat__than">' +
            '<ul class="hop-dat__tt"><li>' + icon('ghim') + 'Khởi hành: <b>' + e(t.khoi_hanh) + '</b></li><li>' + icon('xe') + 'Phương tiện: <b>' + e(t.phuong_tien || 'Xe ô tô') + '</b></li><li>' + icon('gio') + 'Thời gian: <b>' + e(t.thoi_gian) + '</b></li></ul>' +
            '<div><p class="nhan-o" id="nhan-ngay">Chọn ngày khởi hành</p><div class="ngay-chon" role="group" aria-labelledby="nhan-ngay">' + ngayO + '</div></div>' +
            '<div class="ba-nut"><a class="nut nut--cam" id="nut-giu" href="#/dat/' + t.id + (ngayChon ? '?ngay=' + ngayChon : '') + '">Giữ chỗ' + (ngayChon ? ' ngày ' + ngayVN(ngayChon) : '') + '</a>' + nutZalo('nut--xanh') + nutGoi('nut--dem') + '</div>' +
            '<p class="hop-dat__doan"><strong>Đoàn từ 20 khách?</strong> Báo giá riêng theo số khách và ngày đi. <a href="#/bao-gia?tour=' + t.id + '">Xin báo giá đoàn</a></p>' +
            '<p class="hop-dat__gp">' + icon('khien') + '<span>' + giayPhepHtml() + '</span></p>' +
          '</div></div></aside>' +
        '<div class="ct-noi" style="grid-area:noi;min-width:0">' +
          '<nav class="ct-tab" aria-label="Mục trong trang">' + [['tong-quan', 'Tổng quan'], ['lich-trinh', 'Lịch trình'], ['khach-san', 'Khách sạn'], ['lich-gia', 'Lịch và giá'], ['bao-gom', 'Bao gồm'], ['danh-gia', 'Đánh giá']].map(function (x, i) { return '<button type="button" data-den="ct-' + x[0] + '"' + (i === 0 ? ' aria-current="true"' : '') + '>' + x[1] + '</button>'; }).join('') + '</nav>' +
          '<section class="ct-muc" id="ct-tong-quan"><h2>Tổng quan</h2><p class="ct-tomtat">' + e(t.tom_tat) + '</p><ul class="noi-bat">' + t.noi_bat.map(function (n) { return '<li>' + icon('dung') + '<span>' + e(n) + '</span></li>'; }).join('') + '</ul>' + hopDiem(t.diem_den_slug) + '</section>' +
          '<section class="ct-muc" id="ct-lich-trinh"><h2>Lịch trình ' + e(t.thoi_gian) + '</h2><ol class="lt' + (giamCD ? '' : ' dong') + '" id="lt">' + lt + '</ol></section>' +
          '<section class="ct-muc" id="ct-khach-san"><h2>Khách sạn dùng trong tour</h2><p style="color:var(--muc-2);margin-bottom:16px;max-width:65ch">Vạn An chọn một trong các khách sạn dưới đây, tuỳ ngày đi và số khách. Bấm để xem ảnh và tiện nghi.</p><div class="ks-trong-tour">' +
            ks.map(function (k) { return '<a class="ks-nho" href="#/khach-san/' + k.id + '">' + anh(k.anh[0], k.ten) + '<span><strong>' + e(k.ten) + '</strong>' + saoKs(k.sao) + '<span style="display:block">' + e(k.khoang_cach) + '</span><span class="lien-ket">Xem khách sạn' + icon('phai') + '</span></span></a>'; }).join('') + '</div></section>' +
          '<section class="ct-muc" id="ct-lich-gia"><h2>Lịch khởi hành và giá</h2><div class="lich-thang">' + bangLich + '</div><p style="margin-top:8px;font-size:var(--c-14);color:var(--phu)">Giá và số chỗ là dữ liệu mẫu.</p></section>' +
          '<section class="ct-muc" id="ct-bao-gom"><h2>Giá đã bao gồm và chưa bao gồm</h2><div class="bg-hai">' +
            '<div class="co"><h3>' + icon('dung') + 'Đã bao gồm</h3><ul>' + t.bao_gom.map(function (b) { return '<li>' + icon('dung') + '<span>' + e(b) + '</span></li>'; }).join('') + '</ul></div>' +
            '<div class="khong"><h3>' + icon('sai') + 'Chưa bao gồm</h3><ul>' + (t.khong_bao_gom.length ? t.khong_bao_gom : ['Chi phí cá nhân, đồ uống ngoài bữa', 'Thuế VAT nếu cần hoá đơn']).map(function (b) { return '<li>' + icon('sai') + '<span>' + e(b) + '</span></li>'; }).join('') + '</ul></div></div>' +
            '<div class="luu-y">' + icon('luu-y') + '<p><strong>Lưu ý trước khi đi.</strong> ' + (t.nuoc_ngoai ? 'Hộ chiếu còn hạn ít nhất 6 tháng tính tới ngày về. Vạn An hướng dẫn hồ sơ visa cho cả đoàn.' : 'Mang căn cước công dân để nhận phòng. Trẻ em dưới 14 tuổi mang giấy khai sinh.') + ' Giờ đi có thể đổi theo thời tiết, hướng dẫn viên báo trước một ngày.</p></div></section>' +
          '<section class="ct-muc" id="ct-danh-gia"><h2>Khách đã đi nói gì</h2><p style="margin-bottom:16px">' + saoDong(t) + '</p><div class="dg-luoi" style="columns:2 280px">' + dg.map(theDanhGia).join('') + '</div></section>' +
        '</div>' +
      '</div>' +
      '<section class="khoi" aria-labelledby="h-lq"><div class="khoi__dau"><div><h2 id="h-lq">Tour cùng vùng</h2><p>Gợi ý theo điểm đến gần ' + e(t.diem_den) + '.</p></div></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:24px">' + lienQuan.map(theTour).join('') + '</div></section>' +
      '</div>' +
      '<div class="thanh-dat" role="region" aria-label="Đặt tour nhanh">' +
        '<div class="thanh-dat__gia"><span>Giá từ <span class="gia">' + tien(t.gia_tu) + '</span>/khách</span><span id="thanh-ngay">' + (ngayChon ? 'Ngày ' + ngayVN(ngayChon) : 'Hết chỗ') + '</span></div>' +
        '<a class="nut nut--cam" id="thanh-giu" href="#/dat/' + t.id + (ngayChon ? '?ngay=' + ngayChon : '') + '">Giữ chỗ</a>' + nutZalo('nut--xanh', 'Zalo') + nutGoi('nut--dem', 'Gọi') + nutChat('nut--vien', 'Chat') +
      '</div>';
    document.body.classList.add('co-thanh-dat');

    /* Ảnh lớn đổi theo ảnh nhỏ */
    $$('[data-anh]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = +b.dataset.anh;
        $('#anh-lon').innerHTML = anh(t.anh[i], t.ten + ', ảnh ' + (i + 1), 'anh--rong');
        $$('[data-anh]').forEach(function (x) { if (x === b) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
      });
    });
    /* Chọn ngày trong hộp đặt */
    $$('.ngay-o').forEach(function (b) {
      b.addEventListener('click', function () {
        ngayChon = b.dataset.ngay;
        $$('.ngay-o').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        var href = '#/dat/' + t.id + '?ngay=' + ngayChon;
        $('#nut-giu').href = href; $('#nut-giu').textContent = 'Giữ chỗ ngày ' + ngayVN(ngayChon);
        $('#thanh-giu').href = href; $('#thanh-ngay').textContent = 'Ngày ' + ngayVN(ngayChon);
      });
    });
    /* Thanh mục dính: bấm để cuộn, tự đánh dấu mục đang xem */
    $$('[data-den]').forEach(function (b) {
      b.addEventListener('click', function () { document.getElementById(b.dataset.den).scrollIntoView({ behavior: giamCD ? 'auto' : 'smooth', block: 'start' }); });
    });
    if ('IntersectionObserver' in window) {
      var ioTab = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (en.isIntersecting) $$('[data-den]').forEach(function (x) { if (x.dataset.den === en.target.id) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
        });
      }, { rootMargin: '-30% 0px -60% 0px' });
      $$('.ct-muc').forEach(function (s) { ioTab.observe(s); });
      /* Đường lịch trình vẽ dần theo ngày */
      if (!giamCD) {
        var ioLt = new IntersectionObserver(function (es) {
          es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('den'); ioLt.unobserve(en.target); } });
        }, { rootMargin: '0px 0px -25% 0px' });
        $$('.lt-ngay').forEach(function (n) { ioLt.observe(n); });
      }
    } else { $('#lt').classList.remove('dong'); }
    return t.ten + ' · Vạn An Travel';
  }

  /* ---------- Kiểm form dùng chung ---------- */
  function kiemTruong(o) {
    var loi = '';
    var v = (o.value || '').trim();
    if (o.required && !v) loi = o.dataset.loiTrong || 'Vui lòng điền ô này.';
    else if (v && o.type === 'tel' && !/^(0|\+84)\d{9}$/.test(v.replace(/[\s.]/g, ''))) loi = 'Số điện thoại gồm 10 số, bắt đầu bằng 0.';
    else if (v && o.type === 'number') {
      if (o.min && +v < +o.min) loi = o.dataset.loiMin || 'Tối thiểu ' + o.min + '.';
      if (o.max && +v > +o.max) loi = 'Tối đa ' + o.max + '.';
    } else if (v && o.type === 'date' && o.min && v < o.min) loi = 'Chọn ngày từ hôm nay trở đi.';
    hienLoi(o, loi);
    return !loi;
  }
  function hienLoi(o, loi) {
    var p = document.getElementById(o.id + '-loi');
    if (!p) return;
    p.textContent = loi;
    p.classList.toggle('hien-loi', !!loi);
    if (loi) o.setAttribute('aria-invalid', 'true'); else o.removeAttribute('aria-invalid');
  }
  function truong(id, nhan, input, bat, goiY) {
    return '<div class="truong"><label class="nhan-o" for="' + id + '">' + nhan + (bat ? ' <span class="bat" aria-hidden="true">*</span>' : '') + '</label>' + input +
      (goiY ? '<p class="goi-y" id="' + id + '-gy">' + goiY + '</p>' : '') + '<p class="loi" id="' + id + '-loi" role="alert"></p></div>';
  }
  function oNhap(id, kieu, thuoc) {
    return '<input class="o" id="' + id + '" name="' + id + '" type="' + kieu + '" ' + (thuoc || '') + ' aria-describedby="' + id + '-loi' + (/gy/.test(thuoc || '') ? ' ' + id + '-gy' : '') + '">';
  }

  /* ---------- Báo giá đoàn ---------- */
  /* Lưu yêu cầu báo giá rồi sang trang "đã gửi" (form báo giá đoàn và form landing dùng chung) */
  function luuBaoGia(b) {
    S.baoGia = {
      ma: 'BG-' + String(Date.now()).slice(-5), tour: b.tour || '', so: b.so, ngay: b.ngay, ns: b.ns || '', don: b.don || '', ghi: b.ghi || '',
      ten: b.ten, dt_duoi: String(b.dt || '').replace(/\D/g, '').slice(-3), cty: b.cty || '', cd: b.cd || '', diem: b.diem || ''
    };
    ghiS();
    location.hash = '#/bao-gia/da-gui';
  }
  function trangBaoGia(tham) {
    document.body.classList.add('trang-form');
    var t = TOUR_ID[tham.get('tour')];
    var dDiem = DIEM_ID[tham.get('diem')];
    var ns = ['Dưới 2 triệu', '2 tới 4 triệu', '4 tới 8 triệu', 'Trên 8 triệu', 'Chưa rõ'];
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Doanh nghiệp', '#/doanh-nghiep'], ['Xin báo giá đoàn']]) +
      '<div class="form-luoi"><div>' +
        '<h1>Xin báo giá tour đoàn</h1><p class="dan">Điền số khách và ngày dự kiến. Vạn An gửi 2–3 phương án kèm báo giá trong 2 giờ làm việc.</p>' +
        (t ? '<div class="tour-chon">' + anh(t.anh[0], t.ten) + '<div><p style="font-size:var(--c-14);color:var(--phu)">Tour đang hỏi</p><strong>' + e(t.ten) + '</strong><p class="meta"><span>' + e(t.thoi_gian) + '</span><a href="#/tour/' + t.id + '">Xem lại tour</a></p></div></div>' : '') +
        '<form id="form-bg" novalidate>' +
          '<fieldset class="nhom-o"><legend>Chuyến đi</legend>' +
            '<div class="hai-cot">' +
              truong('bg-so', 'Số khách', oNhap('bg-so', 'number', 'inputmode="numeric" min="10" max="2000" required data-loi-trong="Nhập số khách dự kiến." data-loi-min="Đoàn từ 10 khách. Ít hơn thì đặt tour ghép." data-gy'), true, 'Tính cả trẻ em') +
              truong('bg-ngay', 'Ngày đi dự kiến', oNhap('bg-ngay', 'date', 'required min="' + homNay() + '" data-loi-trong="Chọn ngày đi dự kiến."'), true) +
            '</div>' +
            '<fieldset class="truong" style="border:0;padding:0;margin:12px 0 0"><legend class="nhan-o">Ngân sách mỗi khách <span class="bat" aria-hidden="true">*</span></legend><div class="ngan-sach" id="bg-ns">' +
              ns.map(function (n, i) { return '<label><input type="radio" name="bg-ns" id="bg-ns-' + i + '" value="' + n + '"><span>' + n + '</span></label>'; }).join('') +
            '</div><p class="loi" id="bg-ns-loi" role="alert"></p></fieldset>' +
            truong('bg-don', 'Nơi đón đoàn', oNhap('bg-don', 'text', 'required autocomplete="street-address" placeholder="Ví dụ: Toà nhà văn phòng, Cầu Giấy, Hà Nội" data-loi-trong="Nhập nơi đón để Vạn An tính xe."'), true) +
            '<div class="truong"><label class="nhan-o" for="bg-ghi">Ghi chú</label><textarea class="o" id="bg-ghi" name="bg-ghi" placeholder="Ví dụ: cần gala tối thứ hai, có 6 trẻ em, muốn khách sạn sát biển">' + (t ? 'Muốn đi theo chương trình: ' + e(t.ten) + '. ' : dDiem ? 'Muốn đi: ' + e(dDiem.ten) + '. ' : '') + '</textarea></div>' +
          '</fieldset>' +
          '<fieldset class="nhom-o"><legend>Người liên hệ</legend>' +
            '<div class="hai-cot">' +
              truong('bg-ten', 'Họ tên', oNhap('bg-ten', 'text', 'required autocomplete="name" data-loi-trong="Nhập họ tên người liên hệ."'), true) +
              truong('bg-dt', 'Điện thoại', oNhap('bg-dt', 'tel', 'required autocomplete="tel" inputmode="tel" data-loi-trong="Nhập số điện thoại để Vạn An gọi lại."'), true) +
            '</div>' +
            truong('bg-cty', 'Công ty hoặc tổ chức', oNhap('bg-cty', 'text', 'autocomplete="organization"'), false) +
          '</fieldset>' +
          '<button class="nut nut--cam" type="submit">Gửi yêu cầu báo giá</button>' +
        '</form>' +
      '</div>' +
      '<aside class="ben-form"><h2>Sau khi gửi</h2><ol>' + VA.quy_trinh_doan.map(function (b) { return '<li>' + e(b) + '</li>'; }).join('') + '</ol>' +
        '<p style="margin-top:16px;font-size:var(--c-14);color:var(--muc-2)">Cần gấp? Chat, nhắn Zalo hoặc gọi thẳng điều hành.</p><div class="ba-nut">' + nutChat('nut--vien nut--nho') + nutZalo('nut--xanh nut--nho') + nutGoi('nut--dem nut--nho', 'Gọi') + '</div></aside>' +
      '</div></div>';

    var f = $('#form-bg');
    $$('input.o, textarea.o', f).forEach(function (o) { o.addEventListener('blur', function () { kiemTruong(o); }); });
    function kiemNs() {
      var ok = !!$('input[name="bg-ns"]:checked', f);
      var p = $('#bg-ns-loi'); p.textContent = ok ? '' : 'Chọn một mức ngân sách, chưa rõ thì chọn "Chưa rõ".'; p.classList.toggle('hien-loi', !ok);
      return ok;
    }
    $$('input[name="bg-ns"]', f).forEach(function (r) { r.addEventListener('change', kiemNs); });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var dau = null;
      $$('input.o[required]', f).forEach(function (o) { if (!kiemTruong(o) && !dau) dau = o; });
      if (!kiemNs() && !dau) dau = $('#bg-ns-0');
      if (dau) { dau.focus(); return; }
      luuBaoGia({
        tour: t ? t.id : '', so: $('#bg-so').value, ngay: $('#bg-ngay').value, ns: $('input[name="bg-ns"]:checked').value,
        don: $('#bg-don').value.trim(), ghi: $('#bg-ghi').value.trim(), ten: $('#bg-ten').value.trim(),
        dt: $('#bg-dt').value, cty: $('#bg-cty').value.trim()
      });
    });
    return 'Xin báo giá tour đoàn · Vạn An Travel';
  }
  function trangDaGui() {
    var b = S.baoGia;
    var mau = !b;
    if (!b) b = { ma: 'BG-26110', tour: '', so: '86', ngay: '2026-12-12', ns: '2 tới 4 triệu', don: 'Cầu Giấy, Hà Nội', ghi: '', ten: 'Chị Nguyễn Thu Hà', dt_duoi: '123', cty: 'Công ty mẫu' };
    var t = TOUR_ID[b.tour];
    main.innerHTML = '<div class="khung"><div class="xong">' +
      (mau ? '<p class="luu-y" style="margin:0 0 16px">' + icon('luu-y') + '<span>Bạn đang xem trang mẫu. Gửi form báo giá để thấy thông tin của mình.</span></p>' : '') +
      '<div class="xong__dau"><span class="vong">' + icon('dung') + '</span><div><h1>Đã nhận yêu cầu báo giá</h1><p style="color:var(--muc-2);margin-top:8px">Điều hành Vạn An gọi lại số có đuôi <b>' + e(b.dt_duoi) + '</b> trong 2 giờ làm việc.</p></div></div>' +
      '<div class="xong__ma"><span>Mã yêu cầu</span><strong>' + e(b.ma) + '</strong></div>' +
      '<div class="nhom-o"><h2>Thông tin bạn đã gửi</h2><table class="bang-tt"><tbody>' +
        (t ? '<tr><th scope="row">Tour</th><td><a href="#/tour/' + t.id + '">' + e(t.ten) + '</a></td></tr>' : '') +
        '<tr><th scope="row">Số khách</th><td>' + e(b.so) + ' khách</td></tr>' +
        '<tr><th scope="row">Ngày đi dự kiến</th><td>' + e(b.ngay ? ngayVN(b.ngay, true) : '') + '</td></tr>' +
        (b.cd ? '<tr><th scope="row">Loại chương trình</th><td>' + e(b.cd) + '</td></tr>' : '') +
        (b.diem ? '<tr><th scope="row">Điểm đến</th><td>' + e(b.diem) + '</td></tr>' : '') +
        (b.ns ? '<tr><th scope="row">Ngân sách mỗi khách</th><td>' + e(b.ns) + '</td></tr>' : '') +
        (b.don ? '<tr><th scope="row">Nơi đón</th><td>' + e(b.don) + '</td></tr>' : '') +
        '<tr><th scope="row">Người liên hệ</th><td>' + e(b.ten) + (b.cty ? ', ' + e(b.cty) : '') + '</td></tr>' +
        (b.ghi ? '<tr><th scope="row">Ghi chú</th><td>' + e(b.ghi) + '</td></tr>' : '') +
      '</tbody></table></div>' +
      '<div class="nhom-o"><h2>Việc tiếp theo</h2><ol style="padding-left:20px;color:var(--muc-2);display:flex;flex-direction:column;gap:6px">' + VA.quy_trinh_doan.slice(1).map(function (q) { return '<li>' + e(q) + '</li>'; }).join('') + '</ol></div>' +
      '<div class="xong__nut">' + nutZalo('nut--cam', 'Chat Zalo với điều hành') + '<a class="nut nut--xanh" href="#/doanh-nghiep">Xem dịch vụ đoàn</a><a class="lien-ket" href="#/">Về trang chủ' + icon('phai') + '</a></div>' +
      '</div></div>';
    return 'Đã gửi yêu cầu báo giá · Vạn An Travel';
  }

  /* ---------- Giữ chỗ khách lẻ ---------- */
  function trangDat(id, tham) {
    var t = TOUR_ID[id];
    if (!t) return trang404();
    document.body.classList.add('trang-form');
    var lich = t.lich_khoi_hanh;
    var mo = lich.filter(function (l) { return l.ngay === tham.get('ngay') && l.con_cho > 0; })[0] || lichCon(t)[0];
    var st = { ngay: mo ? mo.ngay : '', nl: 2, te: 0 };
    var thang = [];
    lich.forEach(function (l) { var m = l.ngay.slice(0, 7); if (thang.indexOf(m) < 0) thang.push(m); });
    function veThang(m) {
      var p = m.split('-'), y = +p[0], mo2 = +p[1];
      var dau = (new Date(y, mo2 - 1, 1).getDay() + 6) % 7;
      var soNgay = new Date(y, mo2, 0).getDate();
      var o = [];
      for (var i = 0; i < dau; i++) o.push('<td></td>');
      for (var d = 1; d <= soNgay; d++) {
        var ng = m + '-' + String(d).padStart(2, '0');
        var l = lich.filter(function (x) { return x.ngay === ng; })[0];
        if (l) {
          var k = l.con_cho === 0 ? 'het' : l.con_cho <= 4 ? 'it' : 'nhieu';
          o.push('<td><button type="button" data-chon-ngay="' + ng + '" aria-pressed="' + (ng === st.ngay) + '"' + (l.con_cho ? '' : ' disabled') + ' aria-label="' + ngayVN(ng, true) + ', ' + (l.con_cho ? 'còn ' + l.con_cho + ' chỗ, giá ' + tien(l.gia) : 'hết chỗ') + '"><strong>' + d + '</strong><span class="cho-con--' + k + '">' + (l.con_cho ? 'còn ' + l.con_cho : 'hết') + '</span></button></td>');
        } else o.push('<td><span class="trong">' + d + '</span></td>');
      }
      while (o.length % 7) o.push('<td></td>');
      var hang = '';
      for (var r = 0; r < o.length; r += 7) hang += '<tr>' + o.slice(r, r + 7).join('') + '</tr>';
      return '<div class="thang-o"><h3>' + nhanThang(m) + (p[0] === '2026' ? '/2026' : '') + '</h3><table><thead><tr>' + ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(function (x) { return '<th scope="col">' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + hang + '</tbody></table></div>';
    }
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Tour', '#/tour'], [t.ten, '#/tour/' + t.id], ['Giữ chỗ']]) +
      '<div class="form-luoi"><div>' +
        '<h1>Giữ chỗ tour ' + e(t.ten) + '</h1><p class="dan">Chưa cần trả tiền ngay. Vạn An giữ chỗ 24 giờ để bạn chuyển cọc.</p>' +
        '<form id="form-dat" novalidate>' +
          '<fieldset class="nhom-o"><legend>1. Chọn ngày khởi hành</legend><div class="lich-dat" id="lich-dat">' + thang.map(veThang).join('') + '</div>' +
            '<div class="chu-giai"><span class="cho-con cho-con--nhieu">Còn nhiều chỗ</span><span class="cho-con cho-con--it">Sắp hết</span><span class="cho-con cho-con--het">Hết chỗ, không chọn được</span></div><p class="loi" id="dat-ngay-loi" role="alert"></p></fieldset>' +
          '<fieldset class="nhom-o"><legend>2. Số khách</legend>' +
            '<div class="dem-nguoi"><div><strong>Người lớn</strong><small>Từ 12 tuổi · <span id="gia-nl"></span></small></div><div class="dem-nguoi__nut"><button type="button" class="nut-tron" data-dem="nl" data-buoc="-1" aria-label="Bớt một người lớn">' + icon('tru') + '</button><output id="so-nl" aria-live="polite">2</output><button type="button" class="nut-tron" data-dem="nl" data-buoc="1" aria-label="Thêm một người lớn">' + icon('cong') + '</button></div></div>' +
            '<div class="dem-nguoi"><div><strong>Trẻ em</strong><small>Từ 2 tới 11 tuổi · <span id="gia-te"></span></small></div><div class="dem-nguoi__nut"><button type="button" class="nut-tron" data-dem="te" data-buoc="-1" aria-label="Bớt một trẻ em">' + icon('tru') + '</button><output id="so-te" aria-live="polite">0</output><button type="button" class="nut-tron" data-dem="te" data-buoc="1" aria-label="Thêm một trẻ em">' + icon('cong') + '</button></div></div>' +
            '<p class="loi" id="dat-so-loi" role="alert"></p><p style="font-size:var(--c-14);color:var(--phu)">Từ 20 khách trở lên? <a href="#/bao-gia?tour=' + t.id + '">Xin báo giá đoàn</a> để có giá riêng.</p></fieldset>' +
          '<fieldset class="nhom-o"><legend>3. Người đặt</legend><div class="hai-cot">' +
            truong('dat-ten', 'Họ tên', oNhap('dat-ten', 'text', 'required autocomplete="name" data-loi-trong="Nhập họ tên người đặt."'), true) +
            truong('dat-dt', 'Điện thoại', oNhap('dat-dt', 'tel', 'required autocomplete="tel" inputmode="tel" data-loi-trong="Nhập số điện thoại để Vạn An xác nhận."'), true) +
          '</div><div class="truong"><label class="nhan-o" for="dat-ghi">Ghi chú</label><textarea class="o" id="dat-ghi" placeholder="Ví dụ: cần ghép phòng ba, ăn chay"></textarea></div></fieldset>' +
          '<button class="nut nut--cam" type="submit">Giữ chỗ</button>' +
        '</form></div>' +
        '<aside class="ben-form"><div class="tour-chon" style="margin-bottom:12px">' + anh(t.anh[0], t.ten) + '<div><strong>' + e(t.ten) + '</strong><p class="meta"><span>' + e(t.thoi_gian) + '</span><span>Đi từ ' + e(t.khoi_hanh) + '</span></p></div></div>' +
          '<h2>Tạm tính</h2><div class="tong" id="tong"></div>' +
          '<p style="margin-top:16px;font-size:var(--c-14);color:var(--muc-2)">Cần hỏi trước khi giữ chỗ?</p><div class="ba-nut">' + nutChat('nut--vien nut--nho') + nutZalo('nut--xanh nut--nho') + nutGoi('nut--dem nut--nho', 'Gọi') + '</div></aside>' +
      '</div></div>';

    function giaNL() { return st.ngay ? giaCuaNgay(t, st.ngay) : t.gia_tu; }
    function giaTE() { return Math.round(giaNL() * 0.7 / 1000) * 1000; }
    function conCua() { var l = lich.filter(function (x) { return x.ngay === st.ngay; })[0]; return l ? l.con_cho : 0; }
    function tinh() {
      $('#so-nl').textContent = st.nl; $('#so-te').textContent = st.te;
      $('#gia-nl').textContent = tien(giaNL()); $('#gia-te').textContent = tien(giaTE());
      var tong = st.nl * giaNL() + st.te * giaTE();
      $('#tong').innerHTML =
        '<div><span>Ngày đi</span><span>' + (st.ngay ? thuCua(st.ngay) + ', ' + ngayVN(st.ngay, true) : 'Chưa chọn') + '</span></div>' +
        '<div><span>' + st.nl + ' người lớn × ' + tien(giaNL()) + '</span><span>' + tien(st.nl * giaNL()) + '</span></div>' +
        (st.te ? '<div><span>' + st.te + ' trẻ em × ' + tien(giaTE()) + '</span><span>' + tien(st.te * giaTE()) + '</span></div>' : '') +
        '<div class="cuoi"><span>Tổng</span><span>' + tien(tong) + '</span></div>' +
        '<div style="font-size:var(--c-14);color:var(--muc-2)"><span>Cọc giữ chỗ 30% <span class="nhan-mau">số mẫu</span></span><span>' + tien(Math.round(tong * 0.3 / 1000) * 1000) + '</span></div>';
      var con = conCua();
      var p = $('#dat-so-loi');
      var loi = st.ngay && st.nl + st.te > con ? 'Ngày này chỉ còn ' + con + ' chỗ. Bớt khách hoặc chọn ngày khác.' : '';
      p.textContent = loi; p.classList.toggle('hien-loi', !!loi);
      return tong;
    }
    $$('[data-chon-ngay]').forEach(function (b) {
      b.addEventListener('click', function () {
        st.ngay = b.dataset.chonNgay;
        $$('[data-chon-ngay]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        var p = $('#dat-ngay-loi'); p.textContent = ''; p.classList.remove('hien-loi');
        tinh();
      });
    });
    $$('[data-dem]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.dataset.dem;
        st[k] = Math.max(k === 'nl' ? 1 : 0, Math.min(25, st[k] + +b.dataset.buoc));
        tinh();
      });
    });
    var f = $('#form-dat');
    $$('input.o', f).forEach(function (o) { o.addEventListener('blur', function () { kiemTruong(o); }); });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var dau = null;
      if (!st.ngay) { var p = $('#dat-ngay-loi'); p.textContent = 'Chọn một ngày còn chỗ trên lịch.'; p.classList.add('hien-loi'); dau = $('[data-chon-ngay]:not([disabled])'); }
      var tong = tinh();
      if (st.ngay && st.nl + st.te > conCua() && !dau) dau = $('[data-dem="nl"]');
      $$('input.o[required]', f).forEach(function (o) { if (!kiemTruong(o) && !dau) dau = o; });
      if (dau) { dau.focus(); return; }
      S.datCho = { ma: 'VA' + String(Date.now()).slice(-6), tour: t.id, ngay: st.ngay, nl: st.nl, te: st.te, tong: tong, coc: Math.round(tong * 0.3 / 1000) * 1000, ten: $('#dat-ten').value.trim(), dt_duoi: $('#dat-dt').value.replace(/\D/g, '').slice(-3) };
      ghiS();
      location.hash = '#/dat/xong';
    });
    tinh();
    return 'Giữ chỗ ' + t.ten + ' · Vạn An Travel';
  }
  function trangDatXong() {
    var d = S.datCho;
    var mau = !d;
    if (!d) { var t0 = TOUR[1]; var l0 = lichCon(t0)[0]; d = { ma: 'VA261104', tour: t0.id, ngay: l0.ngay, nl: 2, te: 1, tong: 2 * l0.gia + Math.round(l0.gia * 0.7 / 1000) * 1000, ten: 'Khách mẫu', dt_duoi: '123' }; d.coc = Math.round(d.tong * 0.3 / 1000) * 1000; }
    var t = TOUR_ID[d.tour];
    main.innerHTML = '<div class="khung"><div class="xong">' +
      (mau ? '<p class="luu-y" style="margin:0 0 16px">' + icon('luu-y') + '<span>Bạn đang xem trang mẫu. Giữ chỗ một tour để thấy thông tin của mình.</span></p>' : '') +
      '<div class="xong__dau"><span class="vong">' + icon('dung') + '</span><div><h1>Đã giữ chỗ cho bạn</h1><p style="color:var(--muc-2);margin-top:8px">Chỗ được giữ trong 24 giờ. Chuyển cọc trong thời gian này để chắc chỗ.</p></div></div>' +
      '<div class="xong__ma"><span>Mã giữ chỗ</span><strong>' + e(d.ma) + '</strong></div>' +
      '<div class="nhom-o"><h2>Chuyến đi</h2><table class="bang-tt"><tbody>' +
        '<tr><th scope="row">Tour</th><td><a href="#/tour/' + t.id + '">' + e(t.ten) + '</a></td></tr>' +
        '<tr><th scope="row">Ngày đi</th><td>' + thuCua(d.ngay) + ', ' + ngayVN(d.ngay, true) + '</td></tr>' +
        '<tr><th scope="row">Số khách</th><td>' + d.nl + ' người lớn' + (d.te ? ', ' + d.te + ' trẻ em' : '') + '</td></tr>' +
        '<tr><th scope="row">Tổng tạm tính</th><td class="so"><b>' + tien(d.tong) + '</b></td></tr>' +
        '<tr><th scope="row">Người đặt</th><td>' + e(d.ten) + ', số có đuôi ' + e(d.dt_duoi) + '</td></tr>' +
      '</tbody></table></div>' +
      '<div class="nhom-o"><h2>Chuyển khoản cọc <span class="nhan-mau">số mẫu</span></h2><p style="font-size:var(--c-14);color:var(--muc-2)">Thông tin dưới đây là số mẫu cho bản thử, không chuyển tiền thật.</p><table class="bang-tt"><tbody>' +
        '<tr><th scope="row">Số tiền cọc (30%)</th><td class="so"><b class="gia">' + tien(d.coc) + '</b></td></tr>' +
        '<tr><th scope="row">Ngân hàng</th><td>Ngân hàng mẫu, chi nhánh Hà Đông</td></tr>' +
        '<tr><th scope="row">Số tài khoản</th><td class="so">0000 1111 2611 <span class="nhan-mau">số mẫu</span></td></tr>' +
        '<tr><th scope="row">Chủ tài khoản</th><td>Công ty TNHH Du lịch Vạn An</td></tr>' +
        '<tr><th scope="row">Nội dung chuyển khoản</th><td class="so"><b>' + e(d.ma) + '</b></td></tr>' +
      '</tbody></table></div>' +
      '<div class="xong__nut">' + nutZalo('nut--cam', 'Gửi ảnh chuyển khoản qua Zalo') + nutGoi('nut--dem') + '<a class="lien-ket" href="#/tour/' + t.id + '">Xem lại tour' + icon('phai') + '</a></div>' +
      '</div></div>';
    return 'Đã giữ chỗ · Vạn An Travel';
  }

  /* ---------- Khách sạn ---------- */
  var CHU_DE_KS = [
    ['Phòng họp', 'Có phòng họp cho đoàn', 'Hội nghị, tổng kết cuối năm'],
    ['Gần biển', 'Gần biển cho đoàn', 'Đi bộ ra bãi tắm'],
    ['Sân khấu gala', 'Có sân khấu gala', 'Gala dinner, tiệc tối'],
    ['Phòng gia đình', 'Phòng gia đình', 'Đoàn có trẻ nhỏ']
  ];
  function theKs(k) {
    var dung = tourDungKs(k.id);
    return '<article class="ks-the"><div class="ks-the__dau"><a href="#/khach-san/' + k.id + '">' + e(k.ten) + '</a>' + saoKs(k.sao) + '</div>' +
      '<a class="ks-the__anh" href="#/khach-san/' + k.id + '" tabindex="-1" aria-hidden="true"><div class="lon">' + anh(k.anh[0], '') + '</div>' + k.anh.slice(1, 4).map(function (a) { return anh(a, ''); }).join('') + '</a>' +
      '<div class="ks-the__than"><p class="dc">' + icon('ghim') + '<span>' + e(k.dia_chi) + ' · ' + e(k.khoang_cach) + ' · ' + k.so_phong + ' phòng</span></p>' +
        '<ul class="tien-nghi">' + k.tien_nghi.map(function (x) { return '<li>' + icon('dung') + e(x) + '</li>'; }).join('') + '</ul>' +
        '<div class="ks-the__chan">' + (dung.length ? '<a class="lien-ket" href="#/khach-san/' + k.id + '">Tour đi kèm (' + dung.length + ')' + icon('phai') + '</a>' : '<a class="lien-ket" href="#/khach-san/' + k.id + '">Dùng cho đoàn riêng' + icon('phai') + '</a>') + nutZalo('nut--xanh nut--nho', 'Hỏi phòng cho đoàn') + '</div>' +
      '</div></article>';
  }
  function trangKs(tham) {
    var st = { noi: tham.get('noi') || '', cd: tham.get('chu-de') || '', pv: tham.get('pham-vi') || '' };
    var noiCo = {};
    VA.khach_san.forEach(function (k) { noiCo[k.noi_slug] = k.noi; });
    var opt = '<option value="">Tất cả địa điểm</option>' + VUNG.concat(VUNG_QT).map(function (v) {
      return '<optgroup label="' + e(v.ten) + '">' + v.nhom.map(function (n) { return n[1].filter(function (s) { return noiCo[s]; }).map(function (s) { return '<option value="' + s + '">' + e(noiCo[s]) + '</option>'; }).join(''); }).join('') + '</optgroup>';
    }).join('');
    var daDung = [];
    var anhCd = CHU_DE_KS.map(function (c) {
      var k = VA.khach_san.filter(function (x) { return x.tien_nghi.indexOf(c[0]) >= 0 && daDung.indexOf(x.anh[0]) < 0; })[0];
      daDung.push(k.anh[0]);
      return k.anh[0];
    });
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Khách sạn']]) +
      '<div class="khoi__dau" style="margin:16px 0 24px"><div><h1 style="font-size:var(--c-tieu-de)">Khách sạn trong tour Vạn An</h1><p>Khách sạn Vạn An đặt cho đoàn, xếp theo địa điểm. Mỗi khách sạn ghi rõ tour nào đang dùng.</p></div></div>' +
      '<div class="ks-chu-de" role="group" aria-label="Chủ đề khách sạn">' + CHU_DE_KS.map(function (c, i) {
        var dem = VA.khach_san.filter(function (k) { return k.tien_nghi.indexOf(c[0]) >= 0; }).length;
        return '<button type="button" data-cd="' + c[0] + '" aria-pressed="false">' + anh(anhCd[i], '', 'anh--43') + '<span class="chu">' + c[1] + '<small>' + c[2] + ' · ' + dem + ' khách sạn</small></span></button>';
      }).join('') + '</div>' +
      '<div class="ks-loc"><h2 id="ks-tieu">Danh sách theo địa điểm</h2><div class="ks-loc__o">' +
        '<div class="tab-dong" role="tablist" aria-label="Phạm vi" style="margin:0;border:0">' + [['', 'Tất cả'], ['trong', 'Trong nước'], ['ngoai', 'Quốc tế']].map(function (x) { return '<button type="button" role="tab" data-pv="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        '<div><label class="an" for="ks-noi">Địa điểm</label><select class="o" id="ks-noi">' + opt + '</select></div>' +
      '</div></div>' +
      '<p id="ks-dem" aria-live="polite" style="color:var(--muc-2)"></p>' +
      '<div id="ks-kq"></div></div>';

    function cap(ghi) {
      $$('[data-cd]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.cd === st.cd)); });
      $$('[data-pv]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.pv === st.pv)); });
      $('#ks-noi').value = st.noi;
      var ds = VA.khach_san.filter(function (k) {
        if (st.noi && k.noi_slug !== st.noi) return false;
        if (st.cd && k.tien_nghi.indexOf(st.cd) < 0) return false;
        if (st.pv === 'trong' && k.nuoc_ngoai) return false;
        if (st.pv === 'ngoai' && !k.nuoc_ngoai) return false;
        return true;
      });
      var nhom = {};
      ds.forEach(function (k) { (nhom[k.noi_slug] = nhom[k.noi_slug] || []).push(k); });
      var thuTu = Object.keys(nhom).sort(function (a, b) { return THU_TU_DIEM.indexOf(a) - THU_TU_DIEM.indexOf(b); });
      $('#ks-dem').textContent = ds.length + ' khách sạn ở ' + thuTu.length + ' địa điểm' + (st.cd ? ', có ' + st.cd.toLowerCase() : '');
      $('#ks-kq').innerHTML = thuTu.length ? thuTu.map(function (s) {
        var tours = TOUR.filter(function (t) { return t.diem_den_slug === s; });
        return '<section class="ks-nhom" aria-labelledby="ksn-' + s + '"><div class="ks-nhom__dau"><h3 id="ksn-' + s + '">' + e(noiCo[s]) + '</h3><p>' + nhom[s].length + ' khách sạn · dùng trong ' + tours.length + ' tour: ' +
          tours.map(function (t) { return '<a href="#/tour/' + t.id + '">' + e(t.ten) + '</a>'; }).join(', ') + '</p></div>' +
          '<div class="ks-luoi">' + nhom[s].map(theKs).join('') + '</div></section>';
      }).join('') : '<div class="rong-rong" style="margin-top:24px"><p><b>Chưa có khách sạn khớp bộ lọc.</b></p><button type="button" class="nut nut--xanh" id="ks-xoa">Xoá bộ lọc</button></div>';
      var x = $('#ks-xoa'); if (x) x.addEventListener('click', function () { st.noi = ''; st.cd = ''; st.pv = ''; cap(true); });
      ganHieuUng($('#ks-kq'));
      if (ghi) {
        var q = [st.noi && 'noi=' + st.noi, st.cd && 'chu-de=' + encodeURIComponent(st.cd), st.pv && 'pham-vi=' + st.pv].filter(Boolean).join('&');
        history.replaceState(null, '', '#/khach-san' + (q ? '?' + q : ''));
      }
    }
    $$('[data-cd]').forEach(function (b) { b.addEventListener('click', function () { st.cd = st.cd === b.dataset.cd ? '' : b.dataset.cd; cap(true); }); });
    $$('[data-pv]').forEach(function (b) { b.addEventListener('click', function () { st.pv = b.dataset.pv; if (st.noi) st.noi = ''; cap(true); }); });
    $('#ks-noi').addEventListener('change', function () { st.noi = this.value; cap(true); });
    cap(false);
    return 'Khách sạn theo địa điểm · Vạn An Travel';
  }
  function trangCtKs(id) {
    var k = KS_ID[id];
    if (!k) return trang404();
    var tours = tourDungKs(k.id);
    var cungNoi = VA.khach_san.filter(function (x) { return x.noi_slug === k.noi_slug && x.id !== k.id; });
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Khách sạn', '#/khach-san'], [k.noi, '#/khach-san?noi=' + k.noi_slug], [k.ten]]) +
      '<div class="ks-ct" style="margin-top:16px"><div>' +
        '<div class="ks-ct__anh">' + anh(k.anh[0], k.ten + ', toàn cảnh', 'anh--43') + anh(k.anh[1], k.ten + ', khu chung', 'anh--43') + anh(k.anh[2], k.ten + ', phòng nghỉ', 'anh--43') + '</div>' +
        '<h1>' + e(k.ten) + '</h1>' +
        '<p style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center">' + saoKs(k.sao) + '<span class="meta">' + icon('ghim') + e(k.dia_chi) + '</span><span class="nhan-mau">thông tin mẫu</span></p>' +
        '<div class="ks-tt"><div><span>Vị trí</span><strong>' + e(k.khoang_cach) + '</strong></div><div><span>Số phòng</span><strong class="so">' + k.so_phong + '</strong></div><div><span>Hạng</span><strong>' + k.sao + ' sao</strong></div></div>' +
        '<h2 style="font-size:var(--c-24);margin-bottom:12px">Tiện nghi</h2><ul class="tien-nghi">' + k.tien_nghi.map(function (x) { return '<li>' + icon('dung') + e(x) + '</li>'; }).join('') + '</ul>' +
        '<h2 style="font-size:var(--c-24);margin:32px 0 12px">Giới thiệu</h2><p style="max-width:68ch;color:var(--muc-2)">' + e(k.gioi_thieu) + '</p>' +
        '<h2 style="font-size:var(--c-24);margin:40px 0 16px" id="tour-dung">Tour đang dùng khách sạn này</h2>' +
        (tours.length ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:20px">' + tours.map(theTour).join('') + '</div>' : '<p>Chưa có tour mở bán dùng khách sạn này. Đoàn riêng vẫn đặt được.</p>') +
      '</div>' +
      '<aside class="cn-ben">' +
        '<div class="hop-ben hop-ben--cam"><h2>Hỏi phòng cho đoàn</h2><div class="hop-ben__than"><p>Báo số khách và ngày ở. Vạn An giữ phòng và báo giá trọn gói cả xe, ăn.</p>' + nutZalo('nut--xanh nut--rong', 'Hỏi phòng qua Zalo') + nutGoi('nut--dem nut--rong') + '<a class="lien-ket" href="#/bao-gia">Xin báo giá đoàn' + icon('phai') + '</a></div></div>' +
        (cungNoi.length ? '<div class="hop-ben"><h2>Khách sạn khác ở ' + e(k.noi) + '</h2><ul>' + cungNoi.map(function (x) { return '<li><a href="#/khach-san/' + x.id + '"><span>' + e(x.ten) + '</span><span class="dem">' + x.sao + ' sao</span></a></li>'; }).join('') + '</ul></div>' : '') +
      '</aside></div></div>';
    return k.ten + ' · Vạn An Travel';
  }

  /* ---------- Câu chuyện Vạn An ---------- */
  function trangCauChuyen() {
    var soNam = NAM_NAY - NAM_THANH_LAP;
    var ANH_MOC = { '2016': ANH_DOAN.bien, '2017': ANH_DOAN.gala, '2019': TOUR_ID['tour-ha-noi-singapore-4-ngay-3-dem-hang-khong-vietjet-air'].anh[0], '2020–2021': ANH_DOAN.tro_choi, '2023': TOUR_ID['ha-noi-flc-ha-long-sunworld-2-ngay-1-dem'].anh[0] };
    var moc = VA.cau_chuyen.map(function (m) {
      m = Object.assign({}, m, { anh: ANH_MOC[m.nam] || m.anh });
      return '<article class="moc"><p class="moc__nam">' + e(m.nam) + '</p>' +
        '<div class="moc__chu"><h2>' + e(m.tieu_de) + '</h2><p>' + e(m.noi_dung) + '</p>' +
          (m.bia ? '<p class="nhan-mau">nội dung mẫu</p>' : '<p class="nhan-mau">nguồn: ' + e(m.nguon || 'site cũ') + '</p>') + '</div>' +
        '<div class="moc__hinh">' + anh(m.anh, m.tieu_de, 'anh--43') + '</div></article>';
    }).join('');
    var so = CT.so_lieu;
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Câu chuyện Vạn An']]) +
      '<section class="cc-dau"><div><h1>Du lịch cùng Vạn An<span>Tận tâm thấu hiểu, nâng tầm trải nghiệm</span></h1>' +
        '<div class="cc-the-chu"><span>Du lịch mọi nơi</span><span>Theo sát nhu cầu khách hàng</span><span>Tối ưu chi phí</span><span>Đảm bảo chất lượng</span></div></div>' +
        '<div class="cc-dau__dau"><img src="../chung/logo.png" alt="Logo Vạn An Travel"></div></section>' +
      '<section class="cc-ho-so" aria-label="Hồ sơ công ty">' +
        '<div class="cc-ho-so__so"><div><strong>' + soNam + ' năm</strong><span>Từ tháng ' + e(CT.thanh_lap) + '</span></div>' +
          so.slice(1).map(function (s) { return '<div><strong>' + e(s.so) + (s.don_vi === '/5' ? '/5' : '') + '</strong><span>' + (s.don_vi !== '/5' ? e(s.don_vi) + ' ' : '') + e(s.nhan) + '</span></div>'; }).join('') +
          '<span class="nhan-mau" style="color:var(--trang);border-color:rgb(254 254 253 / .5);align-self:flex-start">số liệu mẫu</span></div>' +
        '<div class="cc-ho-so__anh">' + anh(ANH_DOAN.vong, 'Hướng dẫn viên Vạn An tổ chức trò chơi cho đoàn', 'anh--43') +
          '<div class="cc-ho-so__chu"><strong>Công ty TNHH Du lịch Vạn An</strong><span>Trụ sở: ' + e(CT.dia_chi) + '</span><span>Email: ' + e(CT.email) + '</span><span>' + giayPhepHtml() + '</span></div></div>' +
      '</section>' +
      '<section class="khoi" aria-labelledby="h-moc"><div class="khoi__dau"><div><h2 id="h-moc">' + VA.cau_chuyen.length + ' mốc từ 2016 tới nay</h2><p>Câu chuyện kể theo năm. Mốc có nhãn "nội dung mẫu" chờ anh bổ sung chuyện thật.</p></div></div>' +
        '<div class="catalog">' + moc + '</div></section>' +
      '<section class="khoi khoi--xam" style="border-radius:12px;padding-inline:clamp(16px,4vw,48px)" aria-labelledby="h-pc"><div class="phuong-cham">' +
        '<div><h2 id="h-pc">Phương châm của Vạn An</h2><div class="logo-chuyen"><img src="../chung/logo.png" alt=""><p>Logo là chiếc lều dưới chân núi: nơi đoàn dừng chân an toàn sau một ngày đi. <span class="nhan-mau">nội dung mẫu</span></p></div></div>' +
        '<div class="phuong-cham__ds">' +
          '<div><h3>Sứ mệnh</h3><p>' + e(CT.su_menh) + '</p></div>' +
          '<div><h3>Cam kết</h3><p>Báo giá rõ từng khoản. Không phát sinh khi chương trình không đổi.</p></div>' +
          '<div><h3>Thành quả</h3><p>Khách đoàn quay lại năm sau, giới thiệu thêm đơn vị khác.</p></div>' +
        '</div></div></section>' +
      '<section class="khoi" aria-labelledby="h-dvc"><div class="khoi__dau"><div><h2 id="h-dvc">Dịch vụ của Vạn An</h2></div><a class="lien-ket" href="#/doanh-nghiep">Xem chi tiết dịch vụ đoàn' + icon('phai') + '</a></div><div class="dv-catalog">' +
        DICH_VU.map(function (d) { return '<article class="dv-muc">' + anh(d.anh, d.ten, 'anh--43') + '<h3>' + e(d.ten) + '</h3><p>' + e(d.mo_ta) + '</p><p><a class="nut nut--xanh nut--nho" href="#/bao-gia">Hỏi giá</a></p></article>'; }).join('') + '</div></section>' +
      '<section aria-labelledby="h-khc"><h2 id="h-khc" style="font-size:var(--c-24)">Khách hàng doanh nghiệp tiêu biểu</h2><ul class="logo-tuong">' + VA.khach_doanh_nghiep.map(function (k) { return '<li>' + e(k) + '</li>'; }).join('') + '</ul><p class="logo-tuong__ghi">Tên khách hàng là mẫu.</p></section>' +
      '<section style="margin-top:48px"><div class="mo-loi"><div><h2>Đi cùng Vạn An chuyến tới</h2><p>Hỏi lịch khởi hành, hoặc gửi yêu cầu cho đoàn của bạn.</p></div><div style="display:flex;gap:12px;flex-wrap:wrap"><a class="nut nut--cam" href="#/bao-gia">Nhận báo giá đoàn</a><a class="nut nut--trang" href="#/tour">Xem lịch tour</a></div></div></section>' +
      '</div>';
    if (!giamCD && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('den'); io.unobserve(en.target); } }); }, { rootMargin: '0px 0px -40% 0px' });
      $$('.moc').forEach(function (m) { io.observe(m); });
    } else $$('.moc').forEach(function (m) { m.classList.add('den'); });
    return 'Câu chuyện Vạn An · Vạn An Travel';
  }

  /* ---------- Cẩm nang ---------- */
  function hopTuVan() {
    return '<div class="hop-ben hop-ben--cam"><h2>Cần tư vấn chuyến đi?</h2><div class="hop-ben__than"><p>Nhắn điểm đến và số khách. Vạn An trả lời trong giờ làm việc.</p>' + nutZalo('nut--xanh nut--rong') + nutGoi('nut--dem nut--rong') + '</div></div>';
  }
  function trangCamNang(tham) {
    var muc = tham.get('muc') || '';
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Cẩm nang du lịch']]) +
      '<div class="khoi__dau" style="margin:16px 0 24px"><div><h1 style="font-size:var(--c-tieu-de)" id="cn-tieu">Cẩm nang du lịch</h1><p>Kinh nghiệm tổ chức đoàn và chuyện điểm đến, viết bởi điều hành Vạn An.</p></div></div>' +
      '<div class="cn-luoi"><aside class="cn-ben"><div class="hop-ben"><h2>Chuyên mục</h2><ul>' +
        [''].concat(CHUYEN_MUC).map(function (c) { var dem = c ? CAM_NANG.filter(function (x) { return x.chuyen_muc === c; }).length : CAM_NANG.length; return '<li><button type="button" data-muc="' + e(c) + '"><span>' + (c || 'Tất cả bài') + '</span><span class="dem">' + dem + '</span></button></li>'; }).join('') +
        '</ul></div>' + hopTuVan() + '</aside><div id="cn-kq"></div></div></div>';
    function the(c) {
      return '<a class="cn-the" href="#/cam-nang/' + c.id + '">' + anh(c.anh, c.tieu_de) + '<span class="meta"><span class="the-nhan">' + e(c.chuyen_muc) + '</span><span>' + c.phut_doc + ' phút đọc</span></span><h3>' + e(c.tieu_de) + '</h3><p>' + e(c.tom_tat) + '</p></a>';
    }
    function cap(ghi) {
      $$('[data-muc]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.muc === muc)); });
      var ds = CAM_NANG.filter(function (c) { return !muc || c.chuyen_muc === muc; });
      var dau = ds[0];
      $('#cn-tieu').textContent = muc ? 'Cẩm nang: ' + muc : 'Cẩm nang du lịch';
      $('#cn-kq').innerHTML = '<a class="cn-noi-bat" href="#/cam-nang/' + dau.id + '">' + anh(dau.anh, dau.tieu_de, 'anh--43') +
        '<div class="cn-noi-bat__chu"><span class="meta"><span class="the-nhan">' + e(dau.chuyen_muc) + '</span><span>' + dau.phut_doc + ' phút đọc</span><span>' + ngayVN(dau.ngay, true) + '</span></span><h2>' + e(dau.tieu_de) + '</h2><p style="color:var(--muc-2)">' + e(dau.tom_tat) + '</p><span class="lien-ket">Đọc bài' + icon('phai') + '</span></div></a>' +
        (ds.length > 1 ? '<div class="cn-the-luoi">' + ds.slice(1).map(the).join('') + '</div>' : '');
      ganHieuUng($('#cn-kq'));
      if (ghi) history.replaceState(null, '', '#/cam-nang' + (muc ? '?muc=' + encodeURIComponent(muc) : ''));
    }
    $$('[data-muc]').forEach(function (b) { b.addEventListener('click', function () { muc = b.dataset.muc; cap(true); }); });
    cap(false);
    return 'Cẩm nang du lịch · Vạn An Travel';
  }
  /* Bài dài có cấu trúc: mở đầu trả lời nhanh, các H2, đoạn, danh sách, bảng, ảnh chú thích, hỏi đáp, ngày cập nhật, người viết và kiểm */
  function hrefBai(toi) {
    if (!toi) return '#/cam-nang';
    return toi.charAt(0) === '#' ? toi : (CN_ID[toi] ? '#/cam-nang/' + toi : toi);
  }
  function trangBaiMuc(c, t1, t2, cung) {
    var dd = DIEM_ID[c.diem_den_slug];
    var tenDd = dd ? dd.ten : '';
    var gocDd = dd ? '#/diem-den/' + dd.slug : '#/diem-den';
    var phan = (c.muc || []).map(function (m) {
      return '<section class="bai__muc"><h2>' + e(m.h2) + '</h2>' +
        (m.doan || []).map(function (p) { return '<p>' + e(p) + '</p>'; }).join('') +
        (m.ds && m.ds.length ? '<ul class="bai__ds">' + m.ds.map(function (x) { return '<li>' + e(x) + '</li>'; }).join('') + '</ul>' : '') +
        (m.bang && m.bang.cot ? '<div class="bai__bang" role="region" tabindex="0" aria-label="Bảng: ' + e(m.h2) + '"><table class="bai__tb"><thead><tr>' + m.bang.cot.map(function (x) { return '<th scope="col">' + e(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          (m.bang.hang || []).map(function (h) { return '<tr>' + h.map(function (x, i) { return i === 0 ? '<th scope="row">' + e(x) + '</th>' : '<td>' + e(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : '') +
        (m.anh && m.anh.src ? '<figure>' + anh(m.anh.src, m.anh.chu_thich || m.h2, 'anh--43') + '<figcaption>' + e(m.anh.chu_thich || '') + '</figcaption></figure>' : '') +
        '</section>';
    }).join('');
    var lk = (c.lien_ket || []).map(function (l) { return '<li><a class="lien-ket" href="' + e(hrefBai(l.toi)) + '">' + e(l.chu) + icon('phai') + '</a></li>'; }).join('');
    var nv = c.nguoi_viet || {}, nk = c.nguoi_kiem || {};
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Cẩm nang', '#/cam-nang'], [c.chuyen_muc, '#/cam-nang?muc=' + encodeURIComponent(c.chuyen_muc)], [c.tieu_de]]) +
      '<div class="bai"><article class="bai__chinh">' +
        '<p style="margin-top:20px"><span class="the-nhan">' + e(c.chuyen_muc) + '</span></p><h1>' + e(c.tieu_de) + '</h1>' +
        '<p class="meta"><span>' + c.phut_doc + ' phút đọc</span></p>' +
        '<p class="dd-cap-nhat">Cập nhật ' + ngayVN(c.cap_nhat || c.ngay, true) + ' · Viết: ' + e(nv.ten || 'Vạn An') + (nv.chuc_danh ? ', ' + e(nv.chuc_danh) : '') + ' · Kiểm: ' + e(nk.ten || 'Vạn An') + (nk.chuc_danh ? ', ' + e(nk.chuc_danh) : '') + (c.mau ? ' <span class="nhan-mau">tên mẫu</span>' : '') + '</p>' +
        anh(c.anh, c.tieu_de, 'anh--rong', 'bai__bia', true) +
        '<div class="bai__than"><p class="dd-nhanh">' + e(c.mo_dau || c.tom_tat) + '</p>' +
          '<p class="bai__goc">Bài thuộc cẩm nang <a href="' + gocDd + '">du lịch ' + e(tenDd) + '</a>.</p>' + phan +
          (c.hoi_dap && c.hoi_dap.length ? '<section class="bai__muc"><h2>Hỏi đáp</h2>' + hoiDap(c.hoi_dap) + '</section>' : '') +
          (lk ? '<section class="bai__muc"><h2>Đọc tiếp</h2><ul class="bai__ds bai__ds--lk">' + lk + '</ul></section>' : '') +
          '<aside class="hop-tour" aria-label="Tour liên quan">' + anh(t1.anh[0], '') + '<div><p class="nho">Tour liên quan</p><h3><a href="#/tour/' + t1.id + '">' + e(t1.ten) + '</a></h3><p class="meta"><span>' + e(t1.thoi_gian) + '</span><span class="gia">từ ' + tien(t1.gia_tu) + '</span></p></div></aside>' +
          '<div style="display:flex;gap:12px;flex-wrap:wrap">' + nutZalo('nut--xanh', 'Hỏi Vạn An qua Zalo') + '<a class="nut nut--cam" href="#/bao-gia?tour=' + t1.id + '">Nhận báo giá đoàn</a><a class="nut nut--vien" href="' + gocDd + '">Về trang du lịch ' + e(tenDd) + '</a></div>' +
        '</div></article>' +
        '<aside class="cn-ben" style="margin-top:24px">' + hopDiem(c.diem_den_slug) + '<div class="hop-ben"><h2>Chuyên mục</h2><ul>' + CHUYEN_MUC.map(function (m) { return '<li><a href="#/cam-nang?muc=' + encodeURIComponent(m) + '"><span>' + e(m) + '</span><span class="dem">' + CAM_NANG.filter(function (x) { return x.chuyen_muc === m; }).length + '</span></a></li>'; }).join('') + '</ul></div>' +
          hopTuVan() + '<div class="hop-ben"><h2>Tour nhắc tới trong bài</h2><div class="hop-ben__than">' + theTour(t2) + '</div></div></aside>' +
      '</div>' +
      '<section class="khoi" aria-labelledby="h-bk"><div class="khoi__dau"><div><h2 id="h-bk">Đọc tiếp</h2></div></div><div class="cn-the-luoi">' +
        cung.map(function (x) { return '<a class="cn-the" href="#/cam-nang/' + x.id + '">' + anh(x.anh, x.tieu_de) + '<span class="meta"><span class="the-nhan">' + e(x.chuyen_muc) + '</span><span>' + x.phut_doc + ' phút đọc</span></span><h3>' + e(x.tieu_de) + '</h3></a>'; }).join('') + '</div></section></div>';
    var urlBai = GOC_SEO + '/cam-nang/' + c.id + '/';
    datMoTa(c.tom_tat || c.mo_dau);
    var ld = [
      ldCrumb([['Trang chủ', '/'], ['Cẩm nang', '/cam-nang/'], [c.tieu_de, '/cam-nang/' + c.id + '/']]),
      { '@type': 'Article', '@id': urlBai, headline: c.tieu_de, description: c.tom_tat || c.mo_dau, inLanguage: 'vi', image: urlTuyetDoi(c.anh),
        datePublished: c.ngay, dateModified: c.cap_nhat || c.ngay, mainEntityOfPage: urlBai,
        publisher: { '@type': 'Organization', name: 'Vạn An Travel', url: GOC_SEO + '/' } }
    ];
    if (c.hoi_dap && c.hoi_dap.length) ld.push(ldFaq(c.hoi_dap));
    datLd(ld);
    return c.tieu_de + ' · Vạn An Travel';
  }
  function trangBai(id) {
    var c = CAM_NANG.filter(function (x) { return x.id === id; })[0];
    if (!c) return trang404();
    var t1 = TOUR_ID[c.tour_lien_quan[0]], t2 = TOUR_ID[c.tour_lien_quan[1]];
    var cung = CAM_NANG.filter(function (x) { return x.id !== c.id && x.chuyen_muc === c.chuyen_muc; }).concat(CAM_NANG.filter(function (x) { return x.id !== c.id && x.chuyen_muc !== c.chuyen_muc; })).slice(0, 3);
    if (c.muc) return trangBaiMuc(c, t1, t2, cung);
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Cẩm nang', '#/cam-nang'], [c.chuyen_muc, '#/cam-nang?muc=' + encodeURIComponent(c.chuyen_muc)], [c.tieu_de]]) +
      '<div class="bai"><article class="bai__chinh">' +
        '<p style="margin-top:20px"><span class="the-nhan">' + e(c.chuyen_muc) + '</span></p><h1>' + e(c.tieu_de) + '</h1>' +
        '<p class="meta"><span>' + ngayVN(c.ngay, true) + '</span><span>' + c.phut_doc + ' phút đọc</span><span class="nhan-mau">bài mẫu</span></p>' +
        anh(c.anh, c.tieu_de, 'anh--rong', 'bai__bia') +
        '<div class="bai__than"><p>' + e(c.doan[0]) + '</p><h2>Cần chuẩn bị gì</h2><p>' + e(c.doan[1]) + '</p>' +
          '<figure>' + anh(c.anh_giua, 'Ảnh minh hoạ ' + t1.diem_den, 'anh--43') + '<figcaption>' + e(t1.diem_den) + ', ảnh từ chuyến đi của Vạn An.</figcaption></figure>' +
          '<p>' + e(c.doan[2]) + '</p>' +
          '<aside class="hop-tour" aria-label="Tour liên quan">' + anh(t1.anh[0], '') + '<div><p class="nho">Tour liên quan</p><h3><a href="#/tour/' + t1.id + '">' + e(t1.ten) + '</a></h3><p class="meta"><span>' + e(t1.thoi_gian) + '</span><span class="gia">từ ' + tien(t1.gia_tu) + '</span></p></div></aside>' +
          '<h2>Lời khuyên của Vạn An</h2><p>' + e(c.doan[3]) + '</p>' +
          '<div style="display:flex;gap:12px;flex-wrap:wrap">' + nutZalo('nut--xanh', 'Hỏi Vạn An qua Zalo') + '<a class="nut nut--cam" href="#/bao-gia?tour=' + t1.id + '">Nhận báo giá đoàn</a></div>' +
        '</div></article>' +
        '<aside class="cn-ben" style="margin-top:24px">' + hopDiem(c.diem_den_slug) + '<div class="hop-ben"><h2>Chuyên mục</h2><ul>' + CHUYEN_MUC.map(function (m) { return '<li><a href="#/cam-nang?muc=' + encodeURIComponent(m) + '"><span>' + e(m) + '</span><span class="dem">' + CAM_NANG.filter(function (x) { return x.chuyen_muc === m; }).length + '</span></a></li>'; }).join('') + '</ul></div>' +
          hopTuVan() + '<div class="hop-ben"><h2>Tour nhắc tới trong bài</h2><div class="hop-ben__than">' + theTour(t2) + '</div></div></aside>' +
      '</div>' +
      '<section class="khoi" aria-labelledby="h-bk"><div class="khoi__dau"><div><h2 id="h-bk">Đọc tiếp</h2></div></div><div class="cn-the-luoi">' +
        cung.map(function (x) { return '<a class="cn-the" href="#/cam-nang/' + x.id + '">' + anh(x.anh, x.tieu_de) + '<span class="meta"><span class="the-nhan">' + e(x.chuyen_muc) + '</span><span>' + x.phut_doc + ' phút đọc</span></span><h3>' + e(x.tieu_de) + '</h3></a>'; }).join('') + '</div></section></div>';
    return c.tieu_de + ' · Vạn An Travel';
  }

  /* ---------- Đoàn đã đi: một trang uy tín, có lọc, phân trang và trang riêng từng đoàn ---------- */
  /* Dữ liệu chỉ có 8 khách doanh nghiệp, 6 đoàn mẫu và 5 đánh giá khách đoàn. Bản thử cần hàng trăm đoàn để thử lọc và phân trang,
     nên sinh thêm đoàn mẫu từ tên khách, tour và ảnh có sẵn. Hạt giống cố định: mỗi lần tải ra đúng một danh sách. */
  var LOAI_CHUYEN = [['teambuilding', 'Teambuilding'], ['nghi-duong', 'Nghỉ dưỡng'], ['hoi-nghi', 'Hội nghị, sự kiện'], ['khen-thuong', 'Khen thưởng'], ['nuoc-ngoai', 'Nước ngoài']];
  var TEN_LOAI = {};
  LOAI_CHUYEN.forEach(function (x) { TEN_LOAI[x[0]] = x[1]; });
  var QUY_MO = [['duoi-50', '<50', 'Dưới 50 khách', 0, 49], ['50-100', '50–100', '50 tới 100 khách', 50, 100], ['100-200', '100–200', '101 tới 200 khách', 101, 200], ['tren-200', '>200', 'Trên 200 khách', 201, 1e6]];
  var LOAI_TU_CD = { 'cong-doan': 'nghi-duong', 'teambuilding': 'teambuilding', 'gala-dinner': 'nghi-duong', 'hoi-nghi': 'hoi-nghi', 'su-kien': 'hoi-nghi', 'khen-thuong': 'khen-thuong' };
  var NGANH_THEO_TEN = [['thep', 'Sản xuất thép'], ['ngan-hang', 'Tài chính, ngân hàng'], ['dien', 'Điện cơ'], ['hung-thinh', 'Bất động sản'], ['duoc', 'Dược phẩm'], ['xay-dung', 'Xây dựng'], ['bao-hiem', 'Bảo hiểm'], ['truong', 'Giáo dục']];
  function nganhCua(ten) { var k = khongDau(ten); return (NGANH_THEO_TEN.filter(function (n) { return k.indexOf(n[0]) >= 0; })[0] || [0, 'Doanh nghiệp khác'])[1]; }
  /* Mỗi loại chuyến đi về những nơi đoàn hay chọn; Bắc Trung Bộ lặp lại vì đó là thế mạnh của Vạn An */
  var NOI_THEO_LOAI = {
    'teambuilding': ['sam-son', 'hai-tien', 'sam-son', 'cua-lo', 'ninh-binh', 'hoa-binh', 'pu-luong', 'cat-ba', 'thien-cam', 'hai-tien'],
    'nghi-duong': ['sam-son', 'hai-tien', 'cua-lo', 'thien-cam', 'sam-son', 'ha-long', 'cat-ba', 'co-to', 'sapa', 'moc-chau', 'quy-nhon', 'da-lat'],
    'hoi-nghi': ['ha-long', 'sam-son', 'ha-noi', 'quang-ninh', 'da-nang', 'ninh-binh', 'cua-lo'],
    'khen-thuong': ['phu-quoc', 'da-nang', 'quy-nhon', 'con-dao', 'da-lat', 'ha-giang'],
    'nuoc-ngoai': ['nhat-ban', 'han-quoc', 'thai-lan', 'singapore', 'trung-quoc', 'campuchia', 'dai-loan', 'dubai', 'lao']
  };
  var LOAI_TRONG_SO = ['teambuilding', 'teambuilding', 'teambuilding', 'nghi-duong', 'nghi-duong', 'nghi-duong', 'hoi-nghi', 'hoi-nghi', 'khen-thuong', 'nuoc-ngoai', 'nuoc-ngoai'];
  var KHACH_THEO_LOAI = { 'teambuilding': [40, 250], 'nghi-duong': [30, 220], 'hoi-nghi': [80, 400], 'khen-thuong': [15, 60], 'nuoc-ngoai': [15, 45] };
  var BO_PHAN = {
    'teambuilding': ['Khối văn phòng', 'Toàn công ty', 'Nhân viên mới', 'Khối sản xuất'],
    'nghi-duong': ['Công đoàn công ty', 'Khối sản xuất', 'Chi nhánh Thanh Hóa', 'Chi nhánh Nghệ An'],
    'hoi-nghi': ['Hội nghị khách hàng', 'Hội nghị tổng kết năm', 'Hội nghị đại lý'],
    'khen-thuong': ['Nhóm kinh doanh xuất sắc', 'Đại lý xuất sắc', 'Ban lãnh đạo'],
    'nuoc-ngoai': ['Nhóm kinh doanh xuất sắc', 'Đại lý xuất sắc', 'Ban lãnh đạo', 'Công đoàn công ty']
  };
  /* Năm đi: 2020, 2021 ít đoàn vì giãn cách */
  var NAM_TRONG_SO = [2019, 2019, 2020, 2021, 2022, 2022, 2023, 2023, 2024, 2024, 2024, 2025, 2025, 2025, 2026, 2026, 2026];
  var NGUOI_MAU = ['Chị Nguyễn Thanh Hương', 'Anh Lê Văn Thắng', 'Chị Phạm Thu Trang', 'Anh Vũ Đức Minh', 'Chị Đặng Thị Hoa', 'Anh Ngô Quang Huy', 'Chị Trịnh Mai Linh', 'Anh Bùi Tiến Dũng', 'Chị Hoàng Bích Ngọc', 'Anh Đinh Công Sơn'];
  var VAI_MAU = ['Trưởng phòng Hành chính', 'Chủ tịch Công đoàn', 'Phòng Nhân sự', 'Phó giám đốc', 'Trưởng ban tổ chức'];
  /* Lời mẫu ghép hai câu: câu đầu theo loại chuyến (có nơi đi, số khách), câu sau chung */
  var LOI_DAU = {
    'teambuilding': ['Đoàn {n} người chơi teambuilding ở {noi}, kịch bản có phần cho cả người lớn tuổi.', 'Vạn An dựng sân chơi ở {noi} từ sáng sớm, MC giữ nhịp tốt suốt buổi.'],
    'nghi-duong': ['Khách sạn ở {noi} đúng hạng phòng trong báo giá, đoàn {n} người không ai phải đổi phòng.', 'Đoàn {n} người đi {noi}, xe đón đúng giờ ở cả hai điểm.'],
    'hoi-nghi': ['Hội nghị {n} khách ở {noi}, âm thanh và màn chiếu chạy thử từ chiều hôm trước.', 'Phòng họp ở {noi} đủ chỗ cho {n} khách, tiệc tối dọn đúng giờ.'],
    'khen-thuong': ['Chuyến khen thưởng ở {noi} cho {n} người, resort đúng như ảnh gửi trước.', 'Nhóm {n} người được thưởng chuyến {noi}, lịch trình thoáng, có buổi tự do.'],
    'nuoc-ngoai': ['Vạn An lo visa {noi} cho cả {n} người, không ai bị trượt.', 'Đoàn {n} người đi {noi}, trưởng đoàn đi cùng từ sân bay Nội Bài.']
  };
  var LOI_SAU = ['Không phát sinh ngoài báo giá.', 'Ảnh và video gửi lại ngay hôm sau.', 'Năm sau công ty sẽ chọn lại Vạn An.', 'Điều hành trực điện thoại suốt chuyến.', 'Hướng dẫn viên chu đáo với các cô chú lớn tuổi.'];
  var ANH_NHOM = Object.keys(ANH_DOAN_MAU).map(function (k) { return ANH_DOAN_MAU[k]; }).concat([ANH_DOAN.bien, ANH_DOAN.tro_choi, ANH_DOAN.gala, ANH_DOAN.vong]);
  function hatGiong(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function loaiCuaDiem(slug, loai) { var t = TOUR.filter(function (x) { return x.diem_den_slug === slug; })[0]; return t && t.nuoc_ngoai ? 'nuoc-ngoai' : loai; }
  /* Tên công ty mẫu thêm riêng cho bản 4 để hàng logo trang chủ đủ nhiều; tên bịa, có chữ "Mẫu" */
  var KHACH_DN = VA.khach_doanh_nghiep.concat(['Dệt may Mẫu Lam Kinh', 'Sữa Mẫu Đồng Xanh', 'Vận tải Mẫu Bắc Hà', 'Phần mềm Mẫu Vạn Xuân', 'Gốm Mẫu Bát Giang', 'Điện máy Mẫu Thiên Phú', 'Nhựa Mẫu Trường Sơn', 'Ô tô Mẫu Đại Việt']);
  var DOAN_DS = null;
  var DOAN_ID = {};
  function dsDoan() {
    if (DOAN_DS) return DOAN_DS;
    var r = hatGiong(20261103);
    function chon(ds) { return ds[Math.floor(r() * ds.length)]; }
    function khoang(a, b) { return a + Math.floor(r() * (b - a + 1)); }
    var ds = [];
    function them(x) {
      var t = TOUR.filter(function (k) { return k.diem_den_slug === x.slug; });
      t = t[x.thuTour % t.length] || t[0];
      x.tourId = t ? t.id : '';
      x.thoiGian = t ? t.thoi_gian : '';
      x.noiDi = x.noiDi || TEN_DIEM[x.slug] || '';
      x.alt = 'Đoàn ' + x.ten + (x.noiDi ? ' tại ' + x.noiDi : '');
      var goc = khongDau(tenNgan(x.ten) + ' ' + x.noiDi + ' ' + x.thang + ' ' + x.nam), id = goc, k = 2;
      while (DOAN_ID[id]) id = goc + '-' + k++;
      x.id = id;
      DOAN_ID[id] = x;
      ds.push(x);
    }
    /* Sáu đoàn mẫu của trang chủ đứng đầu, giữ nguyên lời và ảnh đang hiện ở trang chủ */
    var dgDung = [];
    DN.doan_mau.forEach(function (m) {
      var h = hoSoDoan(m), dg = danhGiaCuaDoan(m);
      if (dg) dgDung.push(dg);
      var tn = (m.thoi_gian.match(/tháng\s*(\d+)\/(\d+)/) || [0, 6, 2026]);
      them({ ten: m.ten_doanh_nghiep, donVi: 'Toàn công ty', nganh: m.nganh, soKhach: m.so_khach, slug: h.slug, noiDi: h.noiDi, thang: +tn[1], nam: +tn[2],
        loai: loaiCuaDiem(h.slug, LOAI_TU_CD[m.chuyen_de_id] || 'nghi-duong'), anh: h.anh, thuTour: 0, ketQua: m.ket_qua,
        dg: dg ? { diem: dg.diem, loi: dg.noi_dung, nguoi: dg.ten, vai: dg.vai } : null });
    });
    /* Đánh giá khách đoàn chưa gắn với đoàn mẫu nào thì thành một đoàn riêng */
    DANH_GIA.filter(function (d) { return d.khach_doan && dgDung.indexOf(d) < 0; }).forEach(function (d) {
      var t = TOUR_ID[d.tour_id], n = (d.noi_dung.match(/(\d+)\s*(người|khách)/) || [0, 45])[1], p = d.ngay.split('-');
      them({ ten: d.vai.split(', ').pop(), donVi: 'Toàn đoàn', nganh: 'Hội, đoàn thể', soKhach: +n, slug: t.diem_den_slug, thang: +p[1], nam: +p[0],
        loai: loaiCuaDiem(t.diem_den_slug, 'nghi-duong'), anh: t.anh[0], thuTour: 0, dg: { diem: d.diem, loi: d.noi_dung, nguoi: d.ten, vai: d.vai } });
    });
    while (ds.length < 120) {
      var ten = chon(KHACH_DN), nganh = nganhCua(ten), loai = chon(LOAI_TRONG_SO), slug = chon(NOI_THEO_LOAI[loai]);
      var nam = chon(NAM_TRONG_SO), thang = khoang(1, 12);
      if (loai === 'nuoc-ngoai' && (nam === 2020 || nam === 2021)) nam = 2023;
      if (nam === 2026 && thang > 10) thang = khoang(1, 10);
      var kh = KHACH_THEO_LOAI[loai], so = khoang(kh[0], kh[1]);
      var tourDiem = TOUR.filter(function (t) { return t.diem_den_slug === slug; }), thuTour = khoang(0, 3);
      var anhDiem = tourDiem.reduce(function (a, t) { return a.concat(t.anh); }, []);
      var anhDoan = (loai === 'teambuilding' || loai === 'hoi-nghi') && r() < 0.6 ? chon(ANH_NHOM) : chon(anhDiem);
      var dg = null;
      if (r() < 0.38) {
        var noi = TEN_DIEM[slug];
        dg = { diem: chon([4.6, 4.7, 4.8, 4.8, 4.9, 5, 5, 5]), loi: chon(LOI_DAU[loai]).replace('{n}', so).replace('{noi}', noi) + ' ' + chon(LOI_SAU),
          nguoi: chon(NGUOI_MAU), vai: chon(VAI_MAU) + ', ' + ten };
      }
      them({ ten: ten, donVi: nganh === 'Giáo dục' ? 'Giáo viên, nhân viên' : chon(BO_PHAN[loai]), nganh: nganh, soKhach: so, slug: slug, thang: thang, nam: nam, loai: loai, anh: anhDoan, thuTour: thuTour, dg: dg });
    }
    DOAN_DS = ds.map(function (x, i) { x.thu = i; return x; }).sort(function (a, b) { return (b.nam * 100 + b.thang) - (a.nam * 100 + a.thang) || a.thu - b.thu; });
    return DOAN_DS;
  }
  function thangNam(x) { return 'Tháng ' + x.thang + '/' + x.nam; }
  function theDoan(x) {
    return '<li><a class="doan-o" href="#/doan-da-di/' + x.id + '">' +
      '<img src="' + e(x.anh) + '" alt="" loading="lazy" decoding="async">' +
      '<div class="doan-dai-toi"><ul class="doan-dai-toi__nhan"><li><b class="so">' + x.soKhach + '</b> khách</li><li>' + e(x.noiDi) + '</li><li class="so">' + thangNam(x).replace('Tháng ', 'T') + '</li></ul>' +
        '<h3>' + e(tenNgan(x.ten)) + '</h3><p class="doan-o__phu">' + e(x.donVi) + ' · ' + e(TEN_LOAI[x.loai]) + '</p>' +
        (x.dg ? '<blockquote>“' + e(x.dg.loi) + '”</blockquote><p class="doan-o__sao">' + icon('sao') + '<b class="so">' + soThap(x.dg.diem) + '</b><span>' + e(x.dg.nguoi) + '</span></p>' : '') +
      '</div></a></li>';
  }
  var KHOA_HASH = { loai: 'loai', noi: 'noi', nam: 'nam', nganh: 'nganh', quy: 'quy-mo', dg: 'co-danh-gia', sap: 'sap', trang: 'trang' };
  var MOI_TRANG = 12;
  function trangDoanDaDi(tham) {
    var tat = dsDoan();
    var st = {};
    Object.keys(KHOA_HASH).forEach(function (k) { st[k] = tham.get(KHOA_HASH[k]) || ''; });
    st.sap = st.sap || 'moi';
    st.trang = Math.max(1, parseInt(st.trang, 10) || 1);
    var NGANH = [];
    tat.forEach(function (x) { if (NGANH.indexOf(x.nganh) < 0) NGANH.push(x.nganh); });
    NGANH.sort(function (a, b) { return a.localeCompare(b, 'vi'); });
    var NAM = [];
    tat.forEach(function (x) { if (NAM.indexOf(x.nam) < 0) NAM.push(x.nam); });
    NAM.sort(function (a, b) { return b - a; });
    var demNoi = {};
    tat.forEach(function (x) { demNoi[x.slug] = (demNoi[x.slug] || 0) + 1; });
    if (st.noi && !demNoi[st.noi]) st.noi = '';
    var coDg = tat.filter(function (x) { return x.dg; });
    var tb = coDg.reduce(function (a, x) { return a + x.dg.diem; }, 0) / coDg.length;
    var tongKhach = tat.reduce(function (a, x) { return a + x.soKhach; }, 0);

    var noiChon = '<option value="">Tất cả nơi đi</option>' + VUNG.concat(VUNG_QT).map(function (v) {
      var s = [];
      v.nhom.forEach(function (n) { n[1].forEach(function (x) { if (demNoi[x]) s.push(x); }); });
      return s.length ? '<optgroup label="' + e(v.ten) + '">' + s.map(function (x) { return '<option value="' + x + '">' + e(TEN_DIEM[x]) + ' (' + demNoi[x] + ')</option>'; }).join('') + '</optgroup>' : '';
    }).join('');
    var nganhChon = '<option value="">Tất cả ngành</option>' + NGANH.map(function (n) { return '<option value="' + khongDau(n) + '">' + e(n) + '</option>'; }).join('');
    function nhomChip(legend, ma, ds, bon) {
      return '<fieldset class="loc__nhom"><legend>' + legend + '</legend><div class="loc__chip' + (bon ? ' loc__chip--4' : '') + '">' +
        ds.map(function (x) { return '<button type="button" class="chip" data-loc-' + ma + '="' + x[0] + '"' + (x[2] ? ' aria-label="' + e(x[2]) + '"' : '') + '>' + e(x[1]) + '</button>'; }).join('') + '</div></fieldset>';
    }
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Đoàn đã đi']]) +
      '<div class="ds-dau"><h1>Đoàn đã đi cùng Vạn An</h1><p class="ds-dau__phu">Số khách, nơi đi, tháng đi của từng đoàn, kèm lời người phụ trách khi đoàn đã gửi đánh giá. <span class="nhan-mau">tên, ảnh mẫu</span></p></div>' +
      '<div class="dg-tong doan-tong"><div><strong class="so">' + soVN.format(tat.length) + '</strong><span>đoàn đã đi từ ' + NAM[NAM.length - 1] + '</span></div>' +
        '<div><strong class="so">' + soVN.format(tongKhach) + '</strong><span>khách đi cùng các đoàn</span></div>' +
        '<div><strong class="so">' + soThap(tb.toFixed(1)) + '<small>/5</small></strong><span>điểm trung bình, ' + coDg.length + ' đoàn đánh giá</span></div></div>' +
      '<div class="ds-than">' +
        '<aside class="loc" id="loc" aria-label="Bộ lọc đoàn">' +
          '<button type="button" class="loc__dong-mo" aria-expanded="false" aria-controls="loc-ruot"><span style="display:inline-flex;gap:8px;align-items:center">' + icon('loc') + 'Bộ lọc</span><span id="loc-dem" class="the-nhan"></span></button>' +
          '<div class="loc__ruot" id="loc-ruot">' +
            '<div class="loc__nhom"><label class="loc__hop"><input type="checkbox" id="loc-dg"><span>Chỉ đoàn có đánh giá</span></label></div>' +
            nhomChip('Loại chuyến', 'loai', LOAI_CHUYEN) +
            '<div class="loc__nhom"><label class="loc__nhan" for="loc-noi">Nơi đi</label><select class="o" id="loc-noi">' + noiChon + '</select></div>' +
            nhomChip('Năm đi', 'nam', NAM.map(function (n) { return [String(n), String(n)]; }), true) +
            nhomChip('Số khách', 'quy', QUY_MO, true) +
            '<div class="loc__nhom"><label class="loc__nhan" for="loc-nganh">Ngành</label><select class="o" id="loc-nganh">' + nganhChon + '</select></div>' +
            '<div class="loc__nhom"><button type="button" class="lien-ket" id="loc-xoa">Xoá bộ lọc</button></div>' +
          '</div>' +
        '</aside>' +
        '<div>' +
          '<div class="ds-ket" id="doan-ket"><p id="ds-dem" aria-live="polite" tabindex="-1"></p><div><label class="an" for="ds-sap">Sắp xếp</label><select class="o" id="ds-sap"><option value="moi">Đi gần đây nhất</option><option value="dong">Đông khách nhất</option><option value="diem">Điểm đánh giá cao nhất</option></select></div></div>' +
          '<ul class="doan-luoi" id="doan-kq"></ul>' +
          '<nav class="phan-trang" id="phan-trang" aria-label="Chuyển trang danh sách đoàn"></nav>' +
        '</div>' +
      '</div>' +
      '<section class="doan-cuoi"><div class="mo-loi"><div><h2>Đoàn bạn sắp đi?</h2><p>Gửi số khách và ngày dự kiến. Vạn An gọi lại trong 2 giờ làm việc.</p></div><a class="nut nut--cam" href="#/bao-gia">Nhận báo giá đoàn</a></div></section>' +
    '</div>';

    function loc() {
      var q = QUY_MO.filter(function (k) { return k[0] === st.quy; })[0];
      return tat.filter(function (x) {
        if (st.dg && !x.dg) return false;
        if (st.loai && x.loai !== st.loai) return false;
        if (st.noi && x.slug !== st.noi) return false;
        if (st.nam && String(x.nam) !== st.nam) return false;
        if (st.nganh && khongDau(x.nganh) !== st.nganh) return false;
        if (q && (x.soKhach < q[3] || x.soKhach > q[4])) return false;
        return true;
      }).sort(function (a, b) {
        if (st.sap === 'dong') return b.soKhach - a.soKhach;
        if (st.sap === 'diem') return (b.dg ? b.dg.diem : 0) - (a.dg ? a.dg.diem : 0) || (b.nam * 100 + b.thang) - (a.nam * 100 + a.thang);
        return 0;
      });
    }
    function hashCua(trang) {
      var q = Object.keys(KHOA_HASH).filter(function (k) {
        if (k === 'sap') return st.sap !== 'moi';
        if (k === 'trang') return trang > 1;
        return st[k];
      }).map(function (k) { return KHOA_HASH[k] + '=' + encodeURIComponent(k === 'trang' ? trang : k === 'dg' ? 1 : st[k]); }).join('&');
      return '#/doan-da-di' + (q ? '?' + q : '');
    }
    /* Số trang: luôn có trang đầu, trang cuối và hai trang kề trang đang xem; chỗ bỏ qua ghi "…" */
    function veTrang(tong) {
      if (tong < 2) return '';
      var ds = [];
      for (var i = 1; i <= tong; i++) {
        if (i === 1 || i === tong || Math.abs(i - st.trang) <= 1) ds.push(i);
        else if (ds[ds.length - 1] !== '…') ds.push('…');
      }
      function nut(so, chu, nhan) {
        var ngoai = so < 1 || so > tong;
        return '<a class="phan-trang__nut phan-trang__di" href="' + hashCua(so) + '" data-trang="' + so + '" aria-label="' + nhan + '"' + (ngoai ? ' aria-disabled="true" tabindex="-1"' : '') + '>' + chu + '</a>';
      }
      return nut(st.trang - 1, icon('trai') + '<span>Trước</span>', 'Trang trước') +
        '<ol>' + ds.map(function (s) {
          return s === '…' ? '<li class="phan-trang__cach" aria-hidden="true">…</li>' :
            '<li><a class="phan-trang__nut so" href="' + hashCua(s) + '" data-trang="' + s + '" aria-label="Trang ' + s + '"' + (s === st.trang ? ' aria-current="page"' : '') + '>' + s + '</a></li>';
        }).join('') + '</ol>' +
        nut(st.trang + 1, '<span>Sau</span>' + icon('phai'), 'Trang sau');
    }
    function capNhat(ghi) {
      var kq = loc();
      var tong = Math.max(1, Math.ceil(kq.length / MOI_TRANG));
      if (st.trang > tong) st.trang = tong;
      ['loai', 'nam', 'quy'].forEach(function (k) {
        $$('[data-loc-' + k + ']').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-loc-' + k) === st[k])); });
      });
      $('#loc-dg').checked = !!st.dg;
      $('#loc-noi').value = st.noi;
      $('#loc-nganh').value = st.nganh;
      $('#ds-sap').value = st.sap;
      var dem = ['dg', 'loai', 'noi', 'nam', 'quy', 'nganh'].filter(function (k) { return st[k]; }).length;
      $('#loc-dem').textContent = dem ? dem + ' đang chọn' : '';
      $('#loc-xoa').hidden = !dem;
      var dau = (st.trang - 1) * MOI_TRANG;
      $('#ds-dem').innerHTML = '<b>' + kq.length + '</b> đoàn phù hợp' + (tong > 1 ? '<span class="ds-dem__trang"> · đang xem ' + (dau + 1) + '–' + Math.min(dau + MOI_TRANG, kq.length) + '</span>' : '');
      $('#doan-kq').innerHTML = kq.length ? kq.slice(dau, dau + MOI_TRANG).map(theDoan).join('') :
        '<li class="doan-rong"><h2>Chưa có đoàn đúng bộ lọc này</h2><p>Bỏ bớt một điều kiện, hoặc gửi yêu cầu để Vạn An gợi ý chương trình cho đoàn.</p><p class="doan-rong__nut"><button type="button" class="nut nut--vien nut--nho" id="loc-xoa-2">Xoá bộ lọc</button><a class="lien-ket" href="#/bao-gia">Gửi yêu cầu của đoàn' + icon('phai') + '</a></p></li>';
      var x2 = $('#loc-xoa-2'); if (x2) x2.addEventListener('click', xoa);
      $('#phan-trang').innerHTML = veTrang(tong);
      if (ghi) history.replaceState(null, '', hashCua(st.trang));
      document.title = 'Đoàn đã đi' + (st.trang > 1 ? ' · trang ' + st.trang : '') + ' · Vạn An Travel';
    }
    function doi(k, v) { st[k] = v; st.trang = 1; capNhat(true); }
    function xoa() { ['dg', 'loai', 'noi', 'nam', 'quy', 'nganh'].forEach(function (k) { st[k] = ''; }); st.trang = 1; capNhat(true); }
    ['loai', 'nam', 'quy'].forEach(function (k) {
      $$('[data-loc-' + k + ']').forEach(function (b) { b.addEventListener('click', function () { var v = b.getAttribute('data-loc-' + k); doi(k, st[k] === v ? '' : v); }); });
    });
    $('#loc-dg').addEventListener('change', function () { doi('dg', this.checked ? '1' : ''); });
    $('#loc-noi').addEventListener('change', function () { doi('noi', this.value); });
    $('#loc-nganh').addEventListener('change', function () { doi('nganh', this.value); });
    $('#ds-sap').addEventListener('change', function () { doi('sap', this.value); });
    $('#loc-xoa').addEventListener('click', xoa);
    /* Bấm số trang: đổi tại chỗ, cuộn về đầu danh sách, đưa focus về dòng đếm để máy đọc màn hình đọc lại */
    $('#phan-trang').addEventListener('click', function (ev) {
      var a = ev.target.closest('[data-trang]');
      if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      ev.preventDefault();
      if (a.getAttribute('aria-disabled')) return;
      st.trang = +a.dataset.trang;
      capNhat(true);
      $('#doan-ket').scrollIntoView({ block: 'start', behavior: giamCD ? 'auto' : 'smooth' });
      $('#ds-dem').focus({ preventScroll: true });
    });
    var dm = $('.loc__dong-mo');
    dm.addEventListener('click', function () { var mo = $('#loc').classList.toggle('mo'); dm.setAttribute('aria-expanded', String(mo)); });
    capNhat(false);
    return null;
  }

  /* Trang riêng một đoàn: ảnh lớn có dải tối như trang chủ, lời người phụ trách, hành trình theo tour mẫu, ba đoàn tương tự */
  function trangCtDoan(id) {
    dsDoan();
    var x = DOAN_ID[id];
    if (!x) return trang404();
    var t = TOUR_ID[x.tourId];
    var quy = function (d) { return QUY_MO.filter(function (k) { return d.soKhach >= k[3] && d.soKhach <= k[4]; })[0][0]; };
    var tuongTu = DOAN_DS.filter(function (d) { return d !== x; }).map(function (d) {
      return { d: d, diem: (d.loai === x.loai ? 3 : 0) + (d.slug === x.slug ? 2 : 0) + (quy(d) === quy(x) ? 1 : 0) + (d.nganh === x.nganh ? 1 : 0) + (d.dg ? 1.5 : 0) };
    }).sort(function (a, b) { return b.diem - a.diem || a.d.thu - b.d.thu; }).slice(0, 3).map(function (o) { return o.d; });
    var loi = x.dg ?
      '<figure class="doan-loi"><blockquote>“' + e(x.dg.loi) + '”</blockquote><figcaption><span class="sao-dong">' + icon('sao') + '<span><b class="so">' + soThap(x.dg.diem) + '</b> trên 5</span></span><strong>' + e(x.dg.nguoi) + '</strong><span>' + e(x.dg.vai) + '</span></figcaption></figure>' :
      x.ketQua ? '<p class="doan-ct__chu">' + e(x.ketQua) + '</p><p class="doan-ct__ghi">Ghi chép của điều hành đoàn. Đoàn chưa gửi đánh giá.</p>' :
      '<p class="doan-ct__ghi">Đoàn chưa gửi đánh giá. Vạn An đăng lời người phụ trách khi đoàn đồng ý.</p><a class="lien-ket" href="#/doan-da-di?co-danh-gia=1&amp;loai=' + x.loai + '">Đọc đánh giá của các đoàn ' + e(TEN_LOAI[x.loai].toLowerCase()) + icon('phai') + '</a>';
    var lt = t ? '<p class="doan-ct__chu">Đoàn đi theo chương trình ' + e(t.thoi_gian) + ', khởi hành từ ' + e(t.khoi_hanh) + '. Vạn An chỉnh giờ đi, bữa ăn và hoạt động theo yêu cầu của đoàn.</p>' +
      '<ol class="doan-lt">' + t.ngay.map(function (n) { return '<li><span class="doan-lt__so so" aria-hidden="true">' + n.so + '</span><span><small>Ngày ' + n.so + '</small>' + e(n.ten) + '</span></li>'; }).join('') + '</ol>' +
      '<a class="lien-ket" href="#/tour/' + t.id + '">Xem chương trình mẫu: ' + e(t.ten) + icon('phai') + '</a>' : '<p class="doan-ct__ghi">Chưa có chương trình mẫu cho nơi đi này.</p>';
    function dong(nhan, gt) { return '<div><dt>' + nhan + '</dt><dd>' + gt + '</dd></div>'; }
    main.innerHTML = '<div class="khung">' + duongDan([['Trang chủ', '#/'], ['Đoàn đã đi', '#/doan-da-di'], [tenNgan(x.ten)]]) +
      '<div class="doan-ct__anh">' + '<img src="' + e(x.anh) + '" alt="' + e(x.alt) + '" decoding="async">' +
        '<div class="doan-dai-toi"><ul class="doan-dai-toi__nhan"><li><b class="so">' + x.soKhach + '</b> khách</li><li>' + e(x.noiDi) + '</li><li class="so">' + thangNam(x) + '</li></ul>' +
          '<h1>' + e(x.ten) + '</h1><p class="doan-o__phu">' + e(x.donVi) + ' · ' + e(TEN_LOAI[x.loai]) + ' · <span class="nhan-mau nhan-mau--toi">tên, ảnh mẫu</span></p></div></div>' +
      /* Đoàn chưa có lời người phụ trách: đưa hành trình lên trước, mục đánh giá xuống sau */
      '<div class="doan-ct' + (x.dg || x.ketQua ? '' : ' doan-ct--chua-dg') + '">' +
        '<section class="doan-ct__muc doan-ct__loi" aria-labelledby="h-loi"><h2 id="h-loi">' + (x.dg ? 'Lời người phụ trách đoàn' : x.ketQua ? 'Kết quả chuyến đi' : 'Đánh giá của đoàn') + '</h2>' + loi + '</section>' +
        '<aside class="doan-ct__hop" aria-labelledby="h-tt"><h2 id="h-tt">Thông tin đoàn</h2><dl class="doan-tt">' +
          dong('Đơn vị', e(x.ten)) + dong('Bộ phận', e(x.donVi)) + dong('Ngành', e(x.nganh)) + dong('Số khách', '<span class="so">' + x.soKhach + '</span> khách') +
          dong('Nơi đi', '<a href="' + denSlug(x.slug) + '">' + e(x.noiDi) + '</a>') + dong('Thời gian', thangNam(x) + (x.thoiGian ? ', ' + e(x.thoiGian) : '')) +
          dong('Loại chuyến', '<a href="#/doan-da-di?loai=' + x.loai + '">' + e(TEN_LOAI[x.loai]) + '</a>') +
        '</dl><a class="nut nut--cam nut--rong" href="#/bao-gia?diem=' + x.slug + '">Nhận báo giá đoàn tương tự</a>' + nutZalo('nut--vien nut--rong', 'Hỏi nhanh qua Zalo') + '</aside>' +
        '<section class="doan-ct__muc doan-ct__lt" aria-labelledby="h-lt"><h2 id="h-lt">Hành trình</h2>' + lt + '</section>' +
      '</div>' +
      '<section class="doan-ct__tt" aria-labelledby="h-tuong-tu"><div class="khoi__dau"><div><h2 id="h-tuong-tu">Đoàn tương tự</h2><p>Cùng loại chuyến, nơi đi hoặc số khách.</p></div><a class="lien-ket" href="#/doan-da-di?loai=' + x.loai + '">Xem các đoàn ' + e(TEN_LOAI[x.loai].toLowerCase()) + icon('phai') + '</a></div>' +
        '<ul class="doan-luoi doan-luoi--ba">' + tuongTu.map(theDoan).join('') + '</ul></section>' +
    '</div>';
    return x.ten + ' · ' + x.noiDi + ' · Đoàn đã đi · Vạn An Travel';
  }

  function trang404() {
    main.innerHTML = '<div class="khung loi-404"><h1>Không tìm thấy trang này</h1><p>Đường dẫn có thể đã đổi. Về trang chủ hoặc xem danh sách tour.</p><p style="margin-top:20px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap"><a class="nut nut--xanh" href="#/">Về trang chủ</a><a class="nut nut--cam" href="#/tour">Xem tour</a></p></div>';
    return 'Không tìm thấy · Vạn An Travel';
  }

  /* ---------- Hiệu ứng ảnh hiện dần ---------- */
  var ioAnh = (!giamCD && 'IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.remove('cho'); ioAnh.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -40px 0px' }) : null;
  function ganHieuUng(goc) {
    if (!ioAnh) return;
    var h = window.innerHeight;
    $$('.hien', goc).forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top > h - 40) { el.classList.add('cho'); ioAnh.observe(el); }
    });
  }

  /* ---------- Bộ định tuyến ---------- */
  var lanDau = true;
  function dinhTuyen() {
    var h = location.hash.slice(1) || '/';
    if (h.charAt(0) !== '/') return;
    var tach = h.split('?');
    var phan = tach[0].split('/').filter(Boolean);
    var tham = new URLSearchParams(tach[1] || '');
    var p0 = phan[0] || '';
    /* Trang cũ #/doan chuyển hẳn sang landing doanh nghiệp */
    if (p0 === 'doan') { location.replace('#/doanh-nghiep' + (tach[1] ? '?' + tach[1] : '')); return; }
    /* Trang Đánh giá đã gộp vào trang Đoàn đã đi */
    if (p0 === 'danh-gia') { location.replace('#/doan-da-di?co-danh-gia=1'); return; }
    document.body.classList.remove('co-thanh-dat', 'trang-dn', 'trang-form', 'form-dang-xem');
    document.documentElement.classList.remove('co-muc-luc');
    dongChat(false);
    datMoTa(MO_TA_MAC_DINH);
    datLd(null);
    var tieu;
    if (!p0) tieu = tham.get('tc') === '1' ? trangChuHoSo() : trangChu();
    else if (p0 === 'doanh-nghiep') tieu = trangDn(tham);
    else if (p0 === 'diem-den' && !phan[1]) tieu = trangDsDiem(tham);
    else if (p0 === 'diem-den') tieu = trangCtDiem(decodeURIComponent(phan[1]));
    else if (p0 === 'tour' && !phan[1]) tieu = trangDsTour(tham);
    else if (p0 === 'tour') tieu = trangCtTour(decodeURIComponent(phan[1]));
    else if (p0 === 'bao-gia' && phan[1] === 'da-gui') tieu = trangDaGui();
    else if (p0 === 'bao-gia' && !phan[1]) tieu = trangBaoGia(tham);
    else if (p0 === 'dat' && phan[1] === 'xong') tieu = trangDatXong();
    else if (p0 === 'dat' && phan[1]) tieu = trangDat(decodeURIComponent(phan[1]), tham);
    else if (p0 === 'khach-san' && !phan[1]) tieu = trangKs(tham);
    else if (p0 === 'khach-san') tieu = trangCtKs(decodeURIComponent(phan[1]));
    else if (p0 === 'cau-chuyen') tieu = trangCauChuyen();
    else if (p0 === 'cam-nang' && !phan[1]) tieu = trangCamNang(tham);
    else if (p0 === 'cam-nang') tieu = trangBai(decodeURIComponent(phan[1]));
    else if (p0 === 'doan-da-di' && !phan[1]) tieu = trangDoanDaDi(tham);
    else if (p0 === 'doan-da-di') tieu = trangCtDoan(decodeURIComponent(phan[1]));
    else tieu = trang404();
    if (tieu) document.title = tieu;

    var nhom = p0 === 'bao-gia' ? 'doanh-nghiep' : p0;
    $$('[data-menu]').forEach(function (a) { if (a.dataset.menu === nhom) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    dongMenuDt();
    $$('.menu__muc.mo').forEach(function (m) { m.classList.remove('mo'); });
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.menu')) document.activeElement.blur();

    window.scrollTo(0, 0);
    ganHieuUng(main);
    if (!lanDau) main.focus({ preventScroll: true });
    lanDau = false;
  }

  /* ---------- Chat trực tuyến (bản thử: trả lời mẫu, không gửi đi đâu) ---------- */
  var chat = document.getElementById('chat');
  var chatThan = document.getElementById('chat-than');
  var chatNguon = null;
  var chatHen = null;
  function tinChat(ai, html) {
    var d = document.createElement('div');
    d.className = 'tin tin--' + ai;
    d.innerHTML = '<p>' + html + '</p>';
    chatThan.appendChild(d);
    chatThan.scrollTop = chatThan.scrollHeight;
  }
  function cauNhanh() {
    var h = location.hash;
    var m = h.match(/^#\/diem-den\/([^?]+)/);
    var ds = [];
    if (m && DIEM_ID[m[1]]) ds.push(['mua:' + m[1], 'Đi ' + DIEM_ID[m[1]].ten + ' tháng nào đẹp?']);
    var t = h.match(/^#\/tour\/([^?]+)/);
    if (t && TOUR_ID[decodeURIComponent(t[1])]) ds.push(['tour:' + decodeURIComponent(t[1]), 'Tour này còn chỗ ngày nào?']);
    ds.push(['bao-gia', 'Báo giá đoàn 80 khách đi biển'], ['lich', 'Lịch khởi hành gần nhất'], ['vat', 'Có xuất hoá đơn VAT không?']);
    if (ds.length < 4) ds.splice(2, 0, ['gala', 'Tổ chức gala cho 150 khách']);
    return ds.slice(0, 4);
  }
  function traLoi(ma) {
    var p = ma.split(':');
    if (p[0] === 'mua') {
      var d = DIEM_ID[p[1]];
      var tranh = d.mua.filter(function (x) { return x.muc === 'tranh'; }).map(function (x) { return x.thang; });
      return 'Mùa đẹp nhất đi ' + e(d.ten) + ': ' + e(d.so_nhanh.mua_dep.toLowerCase()) + '.' + (tranh.length ? ' Nên tránh tháng ' + tranh.join(', ') + '.' : '') + ' Lịch 12 tháng có ở mục "Mùa đi" trên trang này.';
    }
    if (p[0] === 'tour') {
      var t = TOUR_ID[p[1]];
      var con = lichCon(t).slice(0, 3);
      return con.length ? 'Tour này còn chỗ: ' + con.map(function (l) { return ngayVN(l.ngay) + ' (còn ' + l.con_cho + ')'; }).join(', ') + '. <a href="#/dat/' + t.id + '?ngay=' + con[0].ngay + '">Giữ chỗ ngày ' + ngayVN(con[0].ngay) + '</a>.' : 'Tour này đã hết chỗ các ngày đang mở. <a href="#/bao-gia?tour=' + t.id + '">Hỏi ngày khác</a>.';
    }
    if (p[0] === 'bao-gia') return 'Bạn gửi giúp mình ba thông tin: số khách, ngày dự kiến và ngân sách mỗi khách. Điều hành gửi 2–3 phương án kèm báo giá trong 2 giờ làm việc. <a href="#/bao-gia">Mở form báo giá đoàn</a>.';
    if (p[0] === 'gala') return 'Gala 150 khách thì Sầm Sơn, Hạ Long, Ninh Bình đều có sân khấu và phòng tiệc đủ chỗ. Giá tham khảo từ 450 nghìn mỗi khách. <a href="#/doanh-nghiep">Xem chương trình gala mẫu</a>.';
    if (p[0] === 'lich') {
      var g = [];
      TOUR.forEach(function (t) { t.lich_khoi_hanh.forEach(function (l) { if (l.con_cho > 0 && l.ngay >= homNay()) g.push({ t: t, l: l }); }); });
      g.sort(function (a, b) { return a.l.ngay < b.l.ngay ? -1 : 1; });
      return 'Ba chuyến gần nhất còn chỗ: ' + g.slice(0, 3).map(function (x) { return ngayVN(x.l.ngay) + ' <a href="#/tour/' + x.t.id + '">' + e(x.t.ten) + '</a>'; }).join('; ') + '.';
    }
    if (p[0] === 'vat') {
      var q = DN.hoi_dap.filter(function (x) { return /VAT/.test(x.hoi); })[0];
      return q ? e(q.dap) : 'Có. Vạn An xuất hoá đơn VAT đủ giá trị hợp đồng.';
    }
    return 'Cảm ơn bạn. Đây là bản thử nên tin nhắn chưa gửi tới ai. Trên site thật, điều hành trả lời trong giờ làm việc. Cần gấp thì <a href="#/bao-gia">gửi yêu cầu báo giá</a> hoặc Chat Zalo.';
  }
  function hoiChat(ma, chu) {
    tinChat('khach', e(chu));
    var cho = document.createElement('div');
    cho.className = 'tin tin--ai tin--go';
    cho.innerHTML = '<p><span class="an">Vạn An đang gõ</span><i></i><i></i><i></i></p>';
    chatThan.appendChild(cho);
    chatThan.scrollTop = chatThan.scrollHeight;
    clearTimeout(chatHen);
    chatHen = setTimeout(function () { cho.remove(); tinChat('ai', traLoi(ma)); }, giamCD ? 300 : 900);
  }
  function veCauNhanh() {
    $('#chat-nhanh').innerHTML = cauNhanh().map(function (c) { return '<button type="button" class="chip" data-hoi="' + e(c[0]) + '">' + e(c[1]) + '</button>'; }).join('');
  }
  function moChat(nguon) {
    chatNguon = nguon || null;
    if (!chatThan.childNodes.length) tinChat('ai', 'Chào bạn, mình là Hà ở phòng điều hành Vạn An. Bạn cần hỏi tour đoàn, lịch khởi hành hay khách sạn? Chọn nhanh một câu bên dưới, hoặc gõ câu hỏi.');
    veCauNhanh();
    chat.hidden = false;
    document.body.classList.add('chat-mo');
    $$('[data-chat]').forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });
    var dau = $('#chat-nhanh button');
    (dau || $('#chat-o')).focus();
  }
  function dongChat(traFocus) {
    if (chat.hidden) return;
    chat.hidden = true;
    document.body.classList.remove('chat-mo');
    $$('[data-chat]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    if (traFocus !== false && chatNguon && document.body.contains(chatNguon)) chatNguon.focus();
  }
  document.getElementById('chat-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var o = $('#chat-o');
    var v = o.value.trim();
    if (!v) { o.focus(); return; }
    o.value = '';
    hoiChat('tu-do', v);
  });
  chat.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-hoi]');
    if (b) { hoiChat(b.dataset.hoi, b.textContent); return; }
    if (ev.target.closest('[data-dong-chat]')) dongChat();
  });

  /* ---------- Sự kiện dùng chung ---------- */
  var hop = document.getElementById('hop-lien-he');
  document.addEventListener('click', function (ev) {
    var lh = ev.target.closest('[data-lien-he]');
    if (lh) {
      ev.preventDefault();
      var zalo = lh.dataset.lienHe === 'zalo';
      $('#hop-tieu-de').textContent = zalo ? 'Chat Zalo' : 'Gọi điện';
      $('#hop-loi').textContent = zalo ? 'Bản thử. Trên site thật, nút này mở Zalo hotline ' + CT.hotline + ' (số mẫu) để nhắn với nhân viên Vạn An.' : 'Bản thử. Trên site thật, nút này gọi số ' + CT.hotline + ' (số mẫu) của phòng điều hành.';
      if (hop.showModal) hop.showModal(); else alert($('#hop-loi').textContent);
      return;
    }
    var nc = ev.target.closest('[data-chat]');
    if (nc) { ev.preventDefault(); if (chat.hidden) moChat(nc); else dongChat(); return; }
    var toi = ev.target.closest('[data-toi]');
    if (toi) {
      var dich = document.getElementById(toi.dataset.toi);
      if (dich) {
        if (toi.dataset.chonCd) { var r = $('input[name="dn-cd"][value="' + toi.dataset.chonCd + '"]'); if (r) { r.checked = true; r.dispatchEvent(new Event('change')); } }
        dich.scrollIntoView({ behavior: giamCD ? 'auto' : 'smooth', block: 'start' });
        if (toi.dataset.toi === 'dn-form') setTimeout(function () { var o = $('#dn-so'); if (o) o.focus({ preventScroll: true }); }, giamCD ? 0 : 500);
      }
      return;
    }
    if (ev.target.closest('[data-bo-qua]')) { ev.preventDefault(); main.focus(); return; }
    var tab = ev.target.closest('[data-xo]');
    if (tab) {
      var xo = tab.closest('.xo');
      $$('[data-xo]', xo).forEach(function (b) { b.setAttribute('aria-selected', String(b === tab)); });
      $$('[data-xo-pane]', xo).forEach(function (p) { p.hidden = p.dataset.xoPane !== tab.dataset.xo; });
    }
  });
  hop.addEventListener('click', function (ev) { if (ev.target === hop) hop.close(); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { if (!chat.hidden) { dongChat(); return; } $$('.menu__muc').forEach(function (m) { m.classList.remove('mo'); }); dongMenuDt(); }
  });
  /* Ảnh lỗi thì hiện ảnh giữ chỗ, không để ô trắng */
  document.addEventListener('error', function (ev) {
    var im = ev.target;
    if (!im || im.tagName !== 'IMG' || im.dataset.loi) return;
    im.dataset.loi = '1';
    var o = im.closest('.anh');
    if (o) { im.style.display = 'none'; var g = document.createElement('div'); g.className = 'giu-cho'; g.textContent = 'ảnh giữ chỗ'; o.appendChild(g); }
    else im.style.visibility = 'hidden';
  }, true);

  var nutMenu = document.getElementById('nut-menu');
  var menuDt = document.getElementById('menu-dt');
  function dongMenuDt() { menuDt.hidden = true; nutMenu.setAttribute('aria-expanded', 'false'); }
  nutMenu.addEventListener('click', function () {
    var mo = menuDt.hidden;
    menuDt.hidden = !mo;
    nutMenu.setAttribute('aria-expanded', String(mo));
  });

  /* Nút tìm ở đầu trang: trang chủ thì đưa con trỏ vào ô màn đầu; trang khác thì mở dải tìm dưới menu */
  var nutTim = document.getElementById('nut-tim');
  var timDau = document.getElementById('tim-dau');
  function dongTimDau(veNut) {
    if (timDau.hidden) return;
    timDau.hidden = true; nutTim.setAttribute('aria-expanded', 'false');
    if (veNut) nutTim.focus();
  }
  nutTim.addEventListener('click', function () {
    var oManDau = document.getElementById('tim-diem');
    if (oManDau && oManDau.offsetParent) {
      oManDau.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      oManDau.focus({ preventScroll: true });
      return;
    }
    if (!timDau.hidden) { dongTimDau(true); return; }
    dongMenuDt();
    timDau.hidden = false; nutTim.setAttribute('aria-expanded', 'true');
    document.getElementById('tim-dau-nhap').focus();
  });
  document.getElementById('tim-dau-dong').addEventListener('click', function () { dongTimDau(true); });
  timDau.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !ev.defaultPrevented) dongTimDau(true);
  });
  window.addEventListener('hashchange', function () { dongTimDau(false); });
  ganTim(document.getElementById('tim-dau-nhap'), document.getElementById('tim-dau-gy'), document.getElementById('tim-dau-form'));

  veMenu();
  veChan();
  window.addEventListener('hashchange', dinhTuyen);
  dinhTuyen();
})();
