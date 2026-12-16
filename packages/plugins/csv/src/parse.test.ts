import { describe, it, expect } from 'vitest';
import { parseCsv, parseRows, sniffDelimiter, coerce, guessType } from './parse';

describe('CSV 읽기 — 남이 준 파일을 견딘다', () => {
  it('따옴표 안의 쉼표·줄바꿈·따옴표', () => {
    const t = 'a,b\n"1,2","줄\n바꿈"\n"그는 ""안녕"" 했다",x';
    const g = parseRows(t, ',');
    expect(g[1]).toEqual(['1,2', '줄\n바꿈']);
    expect(g[2][0]).toBe('그는 "안녕" 했다');
  });
  it('CRLF 와 LF 가 섞여도', () => {
    expect(parseRows('a,b\r\n1,2\n3,4\r\n', ',')).toEqual([['a', 'b'], ['1', '2'], ['3', '4']]);
  });
  it('엑셀이 붙인 BOM 을 벗긴다', () => {
    const { headers } = parseCsv('﻿이름,값\n가,1');
    expect(headers).toEqual(['이름', '값']);
  });
  it('구분자를 알아본다', () => {
    expect(sniffDelimiter('a;b;c\n1;2;3')).toBe(';');
    expect(sniffDelimiter('a\tb\n1\t2')).toBe('\t');
    expect(sniffDelimiter('a,b\n1,2')).toBe(',');
    // 따옴표 안의 쉼표에 속으면 안 된다
    expect(sniffDelimiter('"a,a";b\n1;2')).toBe(';');
  });
  it('머리글 없이도', () => {
    const { headers, rows } = parseCsv('1,2\n3,4', { header: false });
    expect(headers).toEqual(['col1', 'col2']);
    expect(rows[1]).toEqual({ col1: 3, col2: 4 });
  });
  it('같은 이름의 머리글은 번호를 붙인다', () => {
    expect(parseCsv('값,값,값\n1,2,3').headers).toEqual(['값', '값_2', '값_3']);
  });
  it('빈 줄은 건너뛴다', () => {
    expect(parseCsv('a,b\n1,2\n\n3,4').rows.length).toBe(2);
  });
  it('칸이 모자란 줄도 채운다', () => {
    expect(parseCsv('a,b,c\n1,2').rows[0]).toEqual({ a: 1, b: 2, c: null });
  });
});

describe('값 알아보기', () => {
  it('숫자·천단위·백분율·불리언', () => {
    expect(coerce('1,234')).toBe(1234);
    expect(coerce('-12.5')).toBe(-12.5);
    expect(coerce('12%')).toBeCloseTo(0.12);
    expect(coerce('TRUE')).toBe(true);
    expect(coerce('')).toBe(null);
  });
  it('0 으로 시작하는 것은 숫자로 안 바꾼다 — 사번·우편번호가 뭉개진다', () => {
    expect(coerce('007')).toBe('007');
    expect(coerce('00000000427')).toBe('00000000427');
    expect(coerce('0')).toBe(0);
    expect(coerce('0.5')).toBe(0.5);
  });
  it('날짜는 글자로 둔다(열 type 이 정한다)', () => {
    expect(coerce('2026-09-09')).toBe('2026-09-09');
  });
  it('typed: false 면 전부 글자', () => {
    expect(parseCsv('a\n1', { typed: false }).rows[0]).toEqual({ a: '1' });
  });
  it('열 타입을 값으로 맞힌다', () => {
    expect(guessType([1, 2, null])).toBe('number');
    expect(guessType([true, false])).toBe('boolean');
    expect(guessType(['2026-01-01', '2026-02-02'])).toBe('date');
    expect(guessType(['가', 1])).toBe('text');
    expect(guessType([])).toBe('text');
  });
});
