// Phan front matter: bia, cam doan, cam on, muc luc, danh muc hinh/bang.
const { p, table, pageBreak } = require('./ooxml');

const SV = 'Vu Minh Hieu';
const MSV = '2251061780';
const LOP = '64CNTT3';
const EMAIL = 'hvuminh998@gmail.com';
const GVHD = 'Trong Xuan Nam';
const TRUONG = 'TRUONG DAI HOC THUY LOI';
const BO1 = 'BO GIAO DUC VA DAO TAO';
const BO2 = 'BO NONG NGHIEP VA PTNT';
const DE_TAI = 'XAY DUNG HE THONG QUAN LY BAO TRI THIET BI EQUIPCARE AI';
const NGHANH = 'Cong nghie thong tin';
const MA_SO = '7480201';
const NAM = '2026';

function biaChinh() {
  return [
    p(BO1, { style: 'Cover' }),
    p(BO2, { style: 'Cover' }),
    p('', { style: 'Cover' }),
    p(TRUONG, { style: 'CoverB' }),
    p('', { style: 'Cover' }),
    p(DE_TAI, { style: 'CoverT' }),
    p('', { style: 'Cover' }),
    p('DO AN TOT NGHIEP', { style: 'Cover' }),
    p('', { style: 'Cover' }),
    p('HA NOI, NAM ' + NAM, { style: 'Cover' }),
  ].join('');
}

function biaPhu() {
  return [
    p(BO1, { style: 'Cover' }),
    p(BO2, { style: 'Cover' }),
    p('', { style: 'Cover' }),
    p(TRUONG, { style: 'CoverB' }),
    p('', { style: 'Cover' }),
    p(DE_TAI, { style: 'CoverT' }),
    p('', { style: 'Cover' }),
    p('DO AN TOT NGHIEP', { style: 'Cover' }),
    p('', { style: 'Cover' }),
    p('HOC VIEN: ' + SV, { style: 'Cover' }),
    p('LOP: ' + LOP + '   MSV: ' + MSV, { style: 'Cover' }),
    p('EMAIL: ' + EMAIL, { style: 'Cover' }),
    p('', { style: 'Cover' }),
    p('NGANH: ' + NGHANH, { style: 'Cover' }),
    p('MA SO: ' + MA_SO, { style: 'Cover' }),
    p('', { style: 'Cover' }),
    p('NGUOI HUONG DAN', { style: 'CoverB' }),
    p('1. ' + GVHD, { style: 'Cover' }),
    p('2.', { style: 'Cover' }),
    p('', { style: 'Cover' }),
    p('HA NOI, NAM ' + NAM, { style: 'Cover' }),
  ].join('');
}

function camDoan() {
  return [
    p('LOI CAM DOAN', { style: 'CoverB' }),
    p(
      'Tac gia xin cam doan day la Do an tot nghiep cua ban than tac gia. ' +
        'Cac ket qua trong Do an tot nghiep nay la trung thuc, va khong sao chep tu bat ky mot nguon nao ' +
        'va duoi bat ky hinh thuc nao. Viec tham khao cac nguon tai lieu da duoc thuc hien trich dan ' +
        'va ghi nguon tai lieu tham khao dung quy dinh.',
      { style: 'Content' },
    ),
    p('', { style: 'Content' }),
    p('', { style: 'Content' }),
    p('Tac gia Do an tot nghiep', { style: 'Content', align: 'center' }),
    p('', { style: 'Content' }),
    p('Chu ky', { style: 'Content', align: 'center' }),
    p('', { style: 'Content' }),
    p(SV, { style: 'Content', align: 'center' }),
  ].join('');
}

function camOn() {
  return [
    p('LOI CAM ON', { style: 'CoverB' }),
    p(
      'Trong qua trinh thuc hien Do an tot nghiep, em xin tran trong cam on GS. TS. Truong Xuan Nam ' +
        'da huong dan em tu khoi tu phan tich yeu cau, thiet ke co so du lieu den lap trinh va kiem thu ' +
        'he thong. Cam on thay bang, cac nguoi huong dan chuyen mon tai Truong Dai hoc Thuy loi da ' +
        'gop y kien thi dung cho Do an.',
      { style: 'Content' },
    ),
    p(
      'Em cung xin cam on toan bo cac ban tu vien trong lop ' + LOP + ' da ho tro, chia se kinh nghiem ' +
        'va cung kip thong tin trong suot qua trinh thuc hien do an. Cuoi cung, em xin cam on gia dinh ' +
        'da luon dong vien va khuyen khich em trong suot nganh hoc tap.',
      { style: 'Content' },
    ),
    p('', { style: 'Content' }),
    p('HA NOI, NAM ' + NAM, { style: 'Content', align: 'right' }),
    p(SV, { style: 'Content', align: 'right' }),
  ].join('');
}

module.exports = { biaChinh, biaPhu, camDoan, camOn, SV, GVHD, DE_TAI };
