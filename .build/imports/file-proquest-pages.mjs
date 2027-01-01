#!/usr/bin/env node
/* Newspaper pages the owner saved from ProQuest by hand from 30 December 2026 to 1 January 2027: McNair Anderson, AGB McNair,
   Saulwick (The Age Poll and Herald Survey), Quadrant, Spectrum, and the Gallup Poll. Files each page, links it from the polls it
   reports, and takes from it the fieldwork days, sample, and publication day it prints. No vote figure changes.
     node .build/imports/file-proquest-pages.mjs [--apply] */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import os from "node:os";
import { writeAtomic } from "../atomic-write.mjs";

const apply = process.argv.includes("--apply"), ART = ".build/poll-articles";
const PAGES = [
  {"file": "Gallup_Sun-Herald_1962-07-08_page-16.pdf", "dir": "Morgan Gallup articles", "saved": "July_8,_1962_(Page_16_of_93).pdf", "id": "2525189910", "paper": "The Sun-Herald", "on": "8 July 1962", "page": 16, "firm": "Morgan", "dates": ["1962-06-15"]},
  {"file": "Gallup_Sun-Herald_1954-11-14_page-12.pdf", "dir": "Morgan Gallup articles", "saved": "November_14,_1954_(Page_12_of_.pdf", "id": "2525049034", "paper": "The Sun-Herald", "on": "14 November 1954", "page": 12, "firm": "Morgan", "dates": ["1954-10-15"]},
  {"file": "Gallup_Sun-Herald_1955-01-16_page-19.pdf", "dir": "Morgan Gallup articles", "saved": "January_16,_1955_(Page_19_of_6.pdf", "id": "2525123284", "paper": "The Sun-Herald", "on": "16 January 1955", "page": 19, "firm": "Morgan", "dates": ["1954-12-15"]},
  {"file": "Gallup_Sun-Herald_1955-03-20_page-25.pdf", "dir": "Morgan Gallup articles", "saved": "March_20,_1955_(Page_25_of_79).pdf", "id": "2524952244", "paper": "The Sun-Herald", "on": "20 March 1955", "page": 25, "firm": "Morgan", "dates": ["1955-02-15"]},
  {"file": "Gallup_Sun-Herald_1958-08-31_page-13.pdf", "dir": "Morgan Gallup articles", "saved": "August_31,_1958_(Page_13_of_11.pdf", "id": "2524983448", "paper": "The Sun-Herald", "on": "31 August 1958", "page": 13, "firm": "Morgan", "dates": ["1958-08-15"]},
  {"file": "AGB-McNair_SMH_1992-03-24_page-1.pdf", "dir": "McNair articles", "saved": "March_24,_1992_(Page_1_of_47).pdf", "id": "2527586585", "paper": "The Sydney Morning Herald", "on": "24 March 1992", "page": 1, "firm": "AGB McNair", "dates": ["1992-03-11"]},
  {"file": "AGB-McNair_SMH_1993-03-11_page-1.pdf", "dir": "McNair articles", "saved": "March_11,_1993_(Page_1_of_89).pdf", "id": "2527561725", "paper": "The Sydney Morning Herald", "on": "11 March 1993", "page": 1, "firm": "AGB McNair", "dates": ["1993-03-06"]},
  {"file": "AGB-McNair_SMH_1993-09-29_page-2.pdf", "dir": "McNair articles", "saved": "September_29,_1993_(Page_2_of_.pdf", "id": "2527686874", "paper": "The Sydney Morning Herald", "on": "29 September 1993", "page": 2, "firm": "AGB McNair", "dates": ["1993-09-29"]},
  {"file": "McNair-Anderson_SMH_1973-12-21_page-10.pdf", "dir": "McNair articles", "saved": "December_21,_1973_(Page_10).pdf", "id": "3389334897", "paper": "The Sydney Morning Herald", "on": "21 December 1973", "page": 10, "firm": "McNair Anderson", "dates": ["1973-12-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1974-02-24_page-3.pdf", "dir": "McNair articles", "saved": "February_24,_1974_(Page_3_of_1.pdf", "id": "2525607354", "paper": "The Sun-Herald", "on": "24 February 1974", "page": 3, "firm": "McNair Anderson", "dates": ["1974-02-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1974-08-18_page-2.pdf", "dir": "McNair articles", "saved": "August_18,_1974_(Page_2_of_103.pdf", "id": "2525853408", "paper": "The Sun-Herald", "on": "18 August 1974", "page": 2, "firm": "McNair Anderson", "dates": ["1974-08-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1974-12-15_page-1.pdf", "dir": "McNair articles", "saved": "December_15,_1974_(Page_1_of_1.pdf", "id": "2525854650", "paper": "The Sun-Herald", "on": "15 December 1974", "page": 1, "firm": "McNair Anderson", "dates": ["1974-12-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-02-23_page-1.pdf", "dir": "McNair articles", "saved": "February_23,_1975_(Page_1_of_1.pdf", "id": "2525615091", "paper": "The Sun-Herald", "on": "23 February 1975", "page": 1, "firm": "McNair Anderson", "dates": ["1975-02-16"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-03-16_page-2.pdf", "dir": "McNair articles", "saved": "March_16,_1975_(Page_2_of_79).pdf", "id": "2525910346", "paper": "The Sun-Herald", "on": "16 March 1975", "page": 2, "firm": "McNair Anderson", "dates": ["1975-03-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-08-17_page-15.pdf", "dir": "McNair articles", "saved": "August_17,_1975_(Page_15_of_11.pdf", "id": "2525855940", "paper": "The Sun-Herald", "on": "17 August 1975", "page": 15, "firm": "McNair Anderson", "dates": ["1975-08-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-09-21_page-2.pdf", "dir": "McNair articles", "saved": "September_21,_1975_(Page_2_of_.pdf", "id": "2525893904", "paper": "The Sun-Herald", "on": "21 September 1975", "page": 2, "firm": "McNair Anderson", "dates": ["1975-09-14"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-10-19_page-1.pdf", "dir": "McNair articles", "saved": "October_19,_1975_(Page_1_of_12.pdf", "id": "2525653440", "paper": "The Sun-Herald", "on": "19 October 1975", "page": 1, "firm": "McNair Anderson", "dates": ["1975-10-12"]},
  {"file": "Quadrant_SMH_1991-12-23_page-3.pdf", "dir": "Quadrant articles", "saved": "December_23,_1991_(Page_3_of_5.pdf", "id": "2805629807", "paper": "The Sydney Morning Herald", "on": "23 December 1991", "page": 3, "firm": "Quadrant", "dates": ["1991-12-22"]},
  {"file": "Saulwick_Age_1972-11-04_page-1.pdf", "dir": "Saulwick articles", "saved": "November_4,_1972_(Page_1_of_11.pdf", "id": "2520879369", "paper": "The Age", "on": "4 November 1972", "page": 1, "firm": "Saulwick", "dates": ["1972-10-29"]},
  {"file": "Saulwick_Age_1972-11-30_page-1.pdf", "dir": "Saulwick articles", "saved": "November_30,_1972_(Page_1_of_5.pdf", "id": "2520789577", "paper": "The Age", "on": "30 November 1972", "page": 1, "firm": "Saulwick", "dates": ["1972-11-26"]},
  {"file": "Saulwick_Age_1974-05-04_page-1.pdf", "dir": "Saulwick articles", "saved": "May_4,_1974_(Page_1_of_133).pdf", "id": "2676036099", "paper": "The Age", "on": "4 May 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-04-28"]},
  {"file": "Saulwick_Age_1974-09-28_page-1.pdf", "dir": "Saulwick articles", "saved": "September_28,_1974_(Page_1_of_.pdf", "id": "2520794450", "paper": "The Age", "on": "28 September 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-09-15"]},
  {"file": "Saulwick_Age_1975-09-06_page-1.pdf", "dir": "Saulwick articles", "saved": "September_6,_1975_(Page_1_of_1.pdf", "id": "2676331258", "paper": "The Age", "on": "6 September 1975", "page": 1, "firm": "Saulwick", "dates": ["1975-08-24"]},
  {"file": "Saulwick_Age_1976-12-04_page-1.pdf", "dir": "Saulwick articles", "saved": "December_4,_1976_(Page_1_of_14.pdf", "id": "2676190383", "paper": "The Age", "on": "4 December 1976", "page": 1, "firm": "Saulwick", "dates": ["1976-11-21"]},
  {"file": "Saulwick_Age_1980-10-07_page-1.pdf", "dir": "Saulwick articles", "saved": "October_7,_1980_(Page_1_of_40).pdf", "id": "2676314553", "paper": "The Age", "on": "7 October 1980", "page": 1, "firm": "Saulwick", "dates": ["1980-09-28"]},
  {"file": "Saulwick_SMH_1973-09-22_page-1.pdf", "dir": "Saulwick articles", "saved": "September_22,_1973_(Page_1_of_.pdf", "id": "3178141189", "paper": "The Sydney Morning Herald", "on": "22 September 1973", "page": 1, "firm": "Saulwick", "dates": ["1973-09-09"]},
  {"file": "Saulwick_SMH_1974-05-16_page-1.pdf", "dir": "Saulwick articles", "saved": "May_16,_1974_(Page_1_of_46).pdf", "id": "2525647477", "paper": "The Sydney Morning Herald", "on": "16 May 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-05-12"]},
  {"file": "Saulwick_SMH_1974-08-17_page-1.pdf", "dir": "Saulwick articles", "saved": "August_17,_1974_(Page_1_of_120.pdf", "id": "2525632194", "paper": "The Sydney Morning Herald", "on": "17 August 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-08-15"]},
  {"file": "Saulwick_SMH_1974-10-19_page-1.pdf", "dir": "Saulwick articles", "saved": "October_19,_1974_(Page_1_of_11.pdf", "id": "2525939525", "paper": "The Sydney Morning Herald", "on": "19 October 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-10-06"]},
  {"file": "Saulwick_SMH_1975-11-03_page-1.pdf", "dir": "Saulwick articles", "saved": "November_3,_1975_(Page_1_of_30.pdf", "id": "2525774741", "paper": "The Sydney Morning Herald", "on": "3 November 1975", "page": 1, "firm": "Saulwick", "dates": ["1975-11-02"]},
  {"file": "Saulwick_SMH_1976-10-02_page-5.pdf", "dir": "Saulwick articles", "saved": "October_2,_1976_(Page_5_of_104.pdf", "id": "2525899845", "paper": "The Sydney Morning Herald", "on": "2 October 1976", "page": 5, "firm": "Saulwick", "dates": ["1976-09-19"]},
  {"file": "Saulwick_SMH_1977-11-30_page-1.pdf", "dir": "Saulwick articles", "saved": "November_30,_1977_(Page_1_of_4.pdf", "id": "2525617659", "paper": "The Sydney Morning Herald", "on": "30 November 1977", "page": 1, "firm": "Saulwick", "dates": ["1977-11-27"]},
  {"file": "Saulwick_SMH_1977-12-07_page-1.pdf", "dir": "Saulwick articles", "saved": "December_7,_1977_(Page_1).pdf", "id": "3389336316", "paper": "The Sydney Morning Herald", "on": "7 December 1977", "page": 1, "firm": "Saulwick", "dates": ["1977-11-27", "1977-12-07"]},
  {"file": "Saulwick_SMH_1978-12-02_page-1.pdf", "dir": "Saulwick articles", "saved": "December_2,_1978_(Page_1_of_11.pdf", "id": "2525789961", "paper": "The Sydney Morning Herald", "on": "2 December 1978", "page": 1, "firm": "Saulwick", "dates": ["1978-11-19"]},
  {"file": "Saulwick_SMH_1980-10-07_page-1.pdf", "dir": "Saulwick articles", "saved": "October_7,_1980_(Page_1_of_28).pdf", "id": "2525903307", "paper": "The Sydney Morning Herald", "on": "7 October 1980", "page": 1, "firm": "Saulwick", "dates": ["1980-09-28"]},
  {"file": "Spectrum_Age_1983-02-14_page-13.pdf", "dir": "Spectrum articles", "saved": "February_14,_1983_(Page_13_of_.pdf", "id": "2520981950", "paper": "The Age", "on": "14 February 1983", "page": 13, "firm": "Spectrum", "dates": ["1983-02-07", "1983-02-10"]},
  {"file": "Spectrum_SMH_1983-02-12_page-2.pdf", "dir": "Spectrum articles", "saved": "February_12,_1983_(Page_2).pdf", "id": "3389405860", "paper": "The Sydney Morning Herald", "on": "12 February 1983", "page": 2, "firm": "Spectrum", "dates": ["1983-02-07", "1983-02-10"]},
  {"file": "Saulwick_SMH_1974-03-09_page-4.pdf", "dir": "Saulwick articles", "saved": "March_9,_1974_(Page_4_of_146).pdf", "id": "2525648713", "paper": "The Sydney Morning Herald", "on": "9 March 1974", "page": 4, "firm": "Saulwick", "dates": ["1974-02-24"]},
  {"file": "Saulwick_SMH_1976-04-21_page-1.pdf", "dir": "Saulwick articles", "saved": "April_21,_1976_(Page_1_of_46).pdf", "id": "2525796912", "paper": "The Sydney Morning Herald", "on": "21 April 1976", "page": 1, "firm": "Saulwick", "dates": ["1976-04-04"]},
  {"file": "Saulwick_Age_1978-04-15_page-1.pdf", "dir": "Saulwick articles", "saved": "April_15,_1978_(Page_1_of_154).pdf", "id": "2520919822", "paper": "The Age", "on": "15 April 1978", "page": 1, "firm": "Saulwick", "dates": ["1978-03-19"]},
  {"file": "Saulwick_SMH_1979-10-02_page-1.pdf", "dir": "Saulwick articles", "saved": "October_2,_1979_(Page_1_of_38).pdf", "id": "2525616491", "paper": "The Sydney Morning Herald", "on": "2 October 1979", "page": 1, "firm": "Saulwick", "dates": ["1979-09-16"]},
  {"file": "Saulwick_SMH_1982-05-14_page-1.pdf", "dir": "Saulwick articles", "saved": "May_14,_1982_(Page_1_of_31).pdf", "id": "2526508851", "paper": "The Sydney Morning Herald", "on": "14 May 1982", "page": 1, "firm": "Saulwick", "dates": ["1982-05-02"]},
  {"file": "Saulwick_Age_1982-09-11_page-1.pdf", "dir": "Saulwick articles", "saved": "September_11,_1982_(Page_1_of_.pdf", "id": "2521449200", "paper": "The Age", "on": "11 September 1982", "page": 1, "firm": "Saulwick", "dates": ["1982-08-29"]},
  {"file": "Saulwick_Age_1984-08-11_page-1.pdf", "dir": "Saulwick articles", "saved": "August_11,_1984_(Page_1_of_178.pdf", "id": "2521134202", "paper": "The Age", "on": "11 August 1984", "page": 1, "firm": "Saulwick", "dates": ["1984-07-29"]},
  {"file": "Saulwick_SMH_1984-11-13_page-6.pdf", "dir": "Saulwick articles", "saved": "November_13,_1984_(Page_6).pdf", "id": "3389431432", "paper": "The Sydney Morning Herald", "on": "13 November 1984", "page": 6, "firm": "Saulwick", "dates": ["1984-11-04"]},
  {"file": "Saulwick_SMH_1985-04-06_page-5.pdf", "dir": "Saulwick articles", "saved": "April_6,_1985_(Page_5_of_133).pdf", "id": "2526277856", "paper": "The Sydney Morning Herald", "on": "6 April 1985", "page": 5, "firm": "Saulwick", "dates": ["1985-03-31"]},
  {"file": "Saulwick_Age_1985-08-06_page-1.pdf", "dir": "Saulwick articles", "saved": "August_6,_1985_(Page_1_of_56).pdf", "id": "2521256181", "paper": "The Age", "on": "6 August 1985", "page": 1, "firm": "Saulwick", "dates": ["1985-07-28"]},
  {"file": "Saulwick_Age_1985-10-07_page-5.pdf", "dir": "Saulwick articles", "saved": "October_7,_1985_(Page_5_of_50).pdf", "id": "2521332320", "paper": "The Age", "on": "7 October 1985", "page": 5, "firm": "Saulwick", "dates": ["1985-09-29"]},
  {"file": "Saulwick_SMH_1986-04-07_page-1.pdf", "dir": "Saulwick articles", "saved": "April_7,_1986_(Page_1_of_69).pdf", "id": "2526459746", "paper": "The Sydney Morning Herald", "on": "7 April 1986", "page": 1, "firm": "Saulwick", "dates": ["1986-03-30"]},
  {"file": "Saulwick_Age_1986-12-06_page-1.pdf", "dir": "Saulwick articles", "saved": "December_6,_1986_(Page_1_of_22.pdf", "id": "2521293073", "paper": "The Age", "on": "6 December 1986", "page": 1, "firm": "Saulwick", "dates": ["1986-11-30"]},
  {"file": "Saulwick_SMH_1987-11-07_page-7.pdf", "dir": "Saulwick articles", "saved": "November_7,_1987_(Page_7_of_28.pdf", "id": "2526725566", "paper": "The Sydney Morning Herald", "on": "7 November 1987", "page": 7, "firm": "Saulwick", "dates": ["1987-11-05"]},
  {"file": "Saulwick_Age_1989-09-01_page-1.pdf", "dir": "Saulwick articles", "saved": "September_1,_1989_(Page_1_of_7.pdf", "id": "2676321326", "paper": "The Age", "on": "1 September 1989", "page": 1, "firm": "Saulwick", "dates": ["1989-08-30"]},
  {"file": "Saulwick_Age_1991-03-08_page-4.pdf", "dir": "Saulwick articles", "saved": "March_8,_1991_(Page_4_of_51).pdf", "id": "2521898499", "paper": "The Age", "on": "8 March 1991", "page": 4, "firm": "Saulwick", "dates": ["1991-03-06"]},
  {"file": "Saulwick_Age_1991-11-27_page-16.pdf", "dir": "Saulwick articles", "saved": "November_27,_1991_(Page_16_of_.pdf", "id": "2521848211", "paper": "The Age", "on": "27 November 1991", "page": 16, "firm": "Saulwick", "dates": ["1991-11-23"]},
  {"file": "Saulwick_SMH_1992-12-08_page-4.pdf", "dir": "Saulwick articles", "saved": "December_8,_1992_(Page_4_of_53.pdf", "id": "3174050620", "paper": "The Sydney Morning Herald", "on": "8 December 1992", "page": 4, "firm": "Saulwick", "dates": ["1992-12-02"]},
  {"file": "Saulwick_SMH_1993-03-01_page-1.pdf", "dir": "Saulwick articles", "saved": "March_1,_1993_(Page_1_of_98).pdf", "id": "2527686572", "paper": "The Sydney Morning Herald", "on": "1 March 1993", "page": 1, "firm": "Saulwick", "dates": ["1993-02-27"]},
  {"file": "McNair-Anderson_SMH_1977-12-03_page-5.pdf", "dir": "McNair articles", "saved": "December_3,_1977_(Page_5).pdf", "id": "3389336570", "paper": "The Sydney Morning Herald", "on": "3 December 1977", "page": 5, "firm": "McNair Anderson", "dates": ["1977-11-27"]},
  {"file": "Saulwick_Age_1986-05-05_page-6.pdf", "dir": "Saulwick articles", "saved": "May_5,_1986_(Page_6_of_40).pdf", "id": "2521165355", "paper": "The Age", "on": "5 May 1986", "page": 6, "firm": "Saulwick", "dates": ["1986-04-27"]},
  {"file": "Saulwick_Age_1986-08-02_page-3.pdf", "dir": "Saulwick articles", "saved": "August_2,_1986_(Page_3_of_204).pdf", "id": "2521195700", "paper": "The Age", "on": "2 August 1986", "page": 3, "firm": "Saulwick", "dates": ["1986-07-27"]},
  {"file": "Saulwick_Age_1986-10-04_page-3.pdf", "dir": "Saulwick articles", "saved": "October_4,_1986_(Page_3_of_230.pdf", "id": "2521243468", "paper": "The Age", "on": "4 October 1986", "page": 3, "firm": "Saulwick", "dates": ["1986-09-28"]},
  {"file": "Saulwick_Age_1986-11-01_page-4.pdf", "dir": "Saulwick articles", "saved": "November_1,_1986_(Page_4_of_24.pdf", "id": "2521417082", "paper": "The Age", "on": "1 November 1986", "page": 4, "firm": "Saulwick", "dates": ["1986-10-26"]},
  {"file": "Saulwick_Age_1988-05-06_page-4.pdf", "dir": "Saulwick articles", "saved": "May_6,_1988_(Page_4_of_113).pdf", "id": "2521269272", "paper": "The Age", "on": "6 May 1988", "page": 4, "firm": "Saulwick", "dates": ["1988-05-04"]},
  {"file": "Spectrum_SMH_1983-02-19_page-6.pdf", "dir": "Spectrum articles", "saved": "February_19,_1983_(Page_6).pdf", "id": "3389405196", "paper": "The Sydney Morning Herald", "on": "19 February 1983", "page": 6, "firm": "Spectrum", "dates": ["1983-02-14", "1983-02-16"]},
  {"file": "AGB-McNair_Age_1992-04-07_page-6.pdf", "dir": "McNair articles", "saved": "April_7,_1992_(Page_6_of_40).pdf", "id": "2521549662", "paper": "The Age", "on": "7 April 1992", "page": 6, "firm": "AGB McNair", "dates": ["1992-03-25"]},
  {"file": "AGB-McNair_Age_1992-06-29_page-3.pdf", "dir": "McNair articles", "saved": "June_29,_1992_(Page_3_of_32).pdf", "id": "2521681623", "paper": "The Age", "on": "29 June 1992", "page": 3, "firm": "AGB McNair", "dates": ["1992-06-17"]},
  {"file": "AGB-McNair_Age_1992-12-14_page-1.pdf", "dir": "McNair articles", "saved": "December_14,_1992_(Page_1_of_3.pdf", "id": "2521739913", "paper": "The Age", "on": "14 December 1992", "page": 1, "firm": "AGB McNair", "dates": ["1992-12-02"]},
  {"file": "AGB-McNair_SMH_1993-02-15_page-1.pdf", "dir": "McNair articles", "saved": "February_15,_1993_(Page_1_of_6.pdf", "id": "2527587483", "paper": "The Sydney Morning Herald", "on": "15 February 1993", "page": 1, "firm": "AGB McNair", "dates": ["1993-02-07"]},
  {"file": "AGB-McNair_Age_1993-02-24_page-1.pdf", "dir": "McNair articles", "saved": "February_24,_1993_(Page_1_of_6.pdf", "id": "2521633668", "paper": "The Age", "on": "24 February 1993", "page": 1, "firm": "AGB McNair", "dates": ["1993-02-13"]},
  {"file": "AGB-McNair_Age_1993-09-01_page-1.pdf", "dir": "McNair articles", "saved": "September_1,_1993_(Page_1_of_6.pdf", "id": "2521557487", "paper": "The Age", "on": "1 September 1993", "page": 1, "firm": "AGB McNair", "dates": ["1993-08-17"]},
  {"file": "AGB-McNair_SMH_1994-09-12_page-2_scan.pdf", "dir": "McNair articles", "saved": "September_12,_1994_(Page_2_of_.pdf", "id": "2527467544", "paper": "The Sydney Morning Herald", "on": "12 September 1994", "page": 2, "firm": "AGB McNair", "dates": ["1994-08-31"]},
  {"file": "AGB-McNair_SMH_1994-11-09_page-1_scan.pdf", "dir": "McNair articles", "saved": "November_9,_1994_(Page_1_of_67.pdf", "id": "2527659168", "paper": "The Sydney Morning Herald", "on": "9 November 1994", "page": 1, "firm": "AGB McNair", "dates": ["1994-10-26"]},
  {"file": "AGB-McNair_SMH_1994-12-05_page-2.pdf", "dir": "McNair articles", "saved": "December_5,_1994_(Page_2_of_67.pdf", "id": "2527398266", "paper": "The Sydney Morning Herald", "on": "5 December 1994", "page": 2, "firm": "AGB McNair", "dates": ["1994-11-23"]},
  {"file": "AGB-McNair_Age_1992-04-07_page-6.pdf", "dir": "McNair articles", "saved": "April_7,_1992_(Page_6_of_40).pdf", "id": "2521549662", "paper": "The Age", "on": "7 April 1992", "page": 6, "firm": "Saulwick", "dates": ["1992-04-03"]},
  {"file": "Saulwick_Age_1974-11-16_page-1.pdf", "dir": "Saulwick articles", "saved": "November_16,_1974_(Page_1_of_1.pdf", "id": "2676019709", "paper": "The Age", "on": "16 November 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-11-10"]},
  {"file": "Saulwick_SMH_1975-12-12_page-12.pdf", "dir": "Saulwick articles", "saved": "December_12,_1975_(Page_12_of_.pdf", "id": "2526030841", "paper": "The Sydney Morning Herald", "on": "12 December 1975", "page": 12, "firm": "Saulwick", "dates": ["1975-12-07"]},
  {"file": "Saulwick_Age_1977-03-19_page-4.pdf", "dir": "Saulwick articles", "saved": "March_19,_1977_(Page_4_of_140).pdf", "id": "2676324750", "paper": "The Age", "on": "19 March 1977", "page": 4, "firm": "Saulwick", "dates": ["1977-03-06"]},
  {"file": "Saulwick_SMH_1977-07-09_page-1.pdf", "dir": "Saulwick articles", "saved": "July_9,_1977_(Page_1_of_104).pdf", "id": "2525951713", "paper": "The Sydney Morning Herald", "on": "9 July 1977", "page": 1, "firm": "Saulwick", "dates": ["1977-06-26"]},
  {"file": "Saulwick_Age_1980-10-15_page-1.pdf", "dir": "Saulwick articles", "saved": "October_15,_1980_(Page_1_of_65.pdf", "id": "2676325672", "paper": "The Age", "on": "15 October 1980", "page": 1, "firm": "Saulwick", "dates": ["1980-10-15"]},
  {"file": "Saulwick_SMH_1984-12-01_page-1.pdf", "dir": "Saulwick articles", "saved": "December_1,_1984_(Page_1).pdf", "id": "3389435199", "paper": "The Sydney Morning Herald", "on": "1 December 1984", "page": 1, "firm": "Saulwick", "dates": ["1984-11-29"]},
  {"file": "ACNielsen_SMH_1998-02-10_page-6.pdf", "dir": "Nielsen articles", "saved": "February_10,_1998_(Page_6_of_6.pdf", "id": "2527571580", "paper": "The Sydney Morning Herald", "on": "10 February 1998", "page": 6, "firm": "ACNielsen", "dates": ["1998-02-01"]},
  {"file": "AGB-McNair_SMH_1994-03-28_page-1_scan.pdf", "dir": "McNair articles", "saved": "March_28,_1994_(Page_1_of_66).pdf", "id": "2527845241", "paper": "The Sydney Morning Herald", "on": "28 March 1994", "page": 1, "firm": "AGB McNair", "dates": ["1994-03-16"]},
  {"file": "AGB-McNair_Age_1992-02-26_page-1.pdf", "dir": "McNair articles", "saved": "February_26,_1992_(Page_1_of_6.pdf", "id": "2521903593", "paper": "The Age", "on": "26 February 1992", "page": 1, "firm": "AGB McNair", "dates": ["1992-02-12"]},
  {"file": "AGB-McNair_Age_1992-07-27_page-3.pdf", "dir": "McNair articles", "saved": "July_27,_1992_(Page_3_of_46).pdf", "id": "2521790922", "paper": "The Age", "on": "27 July 1992", "page": 3, "firm": "AGB McNair", "dates": ["1992-07-15"]},
  {"file": "AGB-McNair_Age_1992-12-01_page-10.pdf", "dir": "McNair articles", "saved": "December_1,_1992_(Page_10_of_4.pdf", "id": "2521849953", "paper": "The Age", "on": "1 December 1992", "page": 10, "firm": "AGB McNair", "dates": ["1992-11-18"]},
  {"file": "AGB-McNair_SMH_1993-01-04_page-1.pdf", "dir": "McNair articles", "saved": "January_4,_1993_(Page_1).pdf", "id": "3389458191", "paper": "The Sydney Morning Herald", "on": "4 January 1993", "page": 1, "firm": "AGB McNair", "dates": ["1992-12-19"]},
  {"file": "AGB-McNair_Age_1992-05-06_page-5.pdf", "dir": "McNair articles", "saved": "May_6,_1992_(Page_5_of_50).pdf", "id": "2521549042", "paper": "The Age", "on": "6 May 1992", "page": 5, "firm": "AGB McNair", "dates": ["1992-04-22"]},
  {"file": "AGB-McNair_Age_1992-09-21_page-3.pdf", "dir": "McNair articles", "saved": "September_21,_1992_(Page_3_of_.pdf", "id": "2521826252", "paper": "The Age", "on": "21 September 1992", "page": 3, "firm": "AGB McNair", "dates": ["1992-09-09"]},
  {"file": "AGB-McNair_Age_1992-11-02_page-17.pdf", "dir": "McNair articles", "saved": "November_2,_1992_(Page_17_of_3.pdf", "id": "2521847430", "paper": "The Age", "on": "2 November 1992", "page": 17, "firm": "AGB McNair", "dates": ["1992-10-21"]},
  {"file": "Saulwick_Age_1980-04-28_page-1.pdf", "dir": "Saulwick articles", "saved": "April_28,_1980_(Page_1_of_38).pdf", "id": "2520784406", "paper": "The Age", "on": "28 April 1980", "page": 1, "firm": "Saulwick", "dates": ["1980-04-13"]},
  {"file": "Saulwick_SMH_1981-05-20_page-1.pdf", "dir": "Saulwick articles", "saved": "May_20,_1981_(Page_1).pdf", "id": "3389384159", "paper": "The Sydney Morning Herald", "on": "20 May 1981", "page": 1, "firm": "Saulwick", "dates": ["1981-05-03"]},
  {"file": "Saulwick_Age_1981-05-20_page-1.pdf", "dir": "Saulwick articles", "saved": "May_20,_1981_(Page_1_of_62).pdf", "id": "2521202302", "paper": "The Age", "on": "20 May 1981", "page": 1, "firm": "Saulwick", "dates": ["1981-05-03"]},
  {"file": "Saulwick_Age_1981-09-09_page-1.pdf", "dir": "Saulwick articles", "saved": "September_9,_1981_(Page_1_of_6.pdf", "id": "2521248597", "paper": "The Age", "on": "9 September 1981", "page": 1, "firm": "Saulwick", "dates": ["1981-08-23"]},
  {"file": "Saulwick_SMH_1984-11-16_page-6.pdf", "dir": "Saulwick articles", "saved": "November_16,_1984_(Page_6).pdf", "id": "3389432513", "paper": "The Sydney Morning Herald", "on": "16 November 1984", "page": 6, "firm": "Saulwick", "dates": ["1984-11-11"]},
  {"file": "Saulwick_Age_1984-11-17_page-3.pdf", "dir": "Saulwick articles", "saved": "November_17,_1984_(Page_3_of_1.pdf", "id": "2564092940", "paper": "The Age", "on": "17 November 1984", "page": 3, "firm": "Saulwick", "dates": ["1984-11-11"], "ratings": true},
  {"file": "Saulwick_Age_1984-11-23_page-1.pdf", "dir": "Saulwick articles", "saved": "November_23,_1984_(Page_1_of_5.pdf", "id": "2564092505", "paper": "The Age", "on": "23 November 1984", "page": 1, "firm": "Saulwick", "dates": ["1984-11-18"]},
  {"file": "Saulwick_Age_1975-12-08_page-1.pdf", "dir": "Saulwick articles", "saved": "December_8,_1975_(Page_1_of_29.pdf", "id": "2520836684", "paper": "The Age", "on": "8 December 1975", "page": 1, "firm": "Saulwick", "dates": ["1975-11-30"]},
  {"file": "Saulwick_Age_1975-12-09_page-5.pdf", "dir": "Saulwick articles", "saved": "December_9,_1975_(Page_5_of_46.pdf", "id": "2520803055", "paper": "The Age", "on": "9 December 1975", "page": 5, "firm": "Saulwick", "dates": ["1975-11-30"]},
  {"file": "Saulwick_Age_1979-05-12_page-1.pdf", "dir": "Saulwick articles", "saved": "May_12,_1979_(Page_1_of_149).pdf", "id": "2520823793", "paper": "The Age", "on": "12 May 1979", "page": 1, "firm": "Saulwick", "dates": ["1979-04-22"], "ratings": true},
  {"file": "Saulwick_Age_1985-11-05_page-1.pdf", "dir": "Saulwick articles", "saved": "November_5,_1985_(Page_1_of_48.pdf", "id": "2521165661", "paper": "The Age", "on": "5 November 1985", "page": 1, "firm": "Saulwick", "dates": ["1985-10-27"], "ratings": true},
  {"file": "Saulwick_Age_1974-12-16_page-1.pdf", "dir": "Saulwick articles", "saved": "December_16,_1974_(Page_1_of_2.pdf", "id": "2520875709", "paper": "The Age", "on": "16 December 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-12-08"]},
  {"file": "Saulwick_SMH_1981-12-09_page-1.pdf", "dir": "Saulwick articles", "saved": "December_9,_1981_(Page_1_of_48.pdf", "id": "2526348724", "paper": "The Sydney Morning Herald", "on": "9 December 1981", "page": 1, "firm": "Saulwick", "dates": ["1981-11-22"]},
  {"file": "Saulwick_Age_1984-10-06_page-5.pdf", "dir": "Saulwick articles", "saved": "October_6,_1984_(Page_5_of_191.pdf", "id": "2521242305", "paper": "The Age", "on": "6 October 1984", "page": 5, "firm": "Saulwick", "dates": ["1984-09-23"]},
  {"file": "Saulwick_SMH_1984-10-06_page-6.pdf", "dir": "Saulwick articles", "saved": "October_6,_1984_(Page_6).pdf", "id": "3389426549", "paper": "The Sydney Morning Herald", "on": "6 October 1984", "page": 6, "firm": "Saulwick", "dates": ["1984-09-23"]},
  {"file": "Saulwick_Age_1985-09-10_page-5.pdf", "dir": "Saulwick articles", "saved": "September_10,_1985_(Page_5_of_.pdf", "id": "2521282020", "paper": "The Age", "on": "10 September 1985", "page": 5, "firm": "Saulwick", "dates": ["1985-08-31"]},
  {"file": "Saulwick_SMH_1985-11-04_page-1.pdf", "dir": "Saulwick articles", "saved": "November_4,_1985_(Page_1_of_61.pdf", "id": "2526212802", "paper": "The Sydney Morning Herald", "on": "4 November 1985", "page": 1, "firm": "Saulwick", "dates": ["1985-10-27"]},
  {"file": "McNair-Anderson_Sun-Herald_1985-11-17_page-22.pdf", "dir": "McNair articles", "saved": "November_17,_1985_(Page_22_of_.pdf", "id": "2526293207", "paper": "The Sun-Herald", "on": "17 November 1985", "page": 22, "firm": "McNair Anderson", "dates": ["1985-11-10"]},
  {"file": "Saulwick_Age_1986-09-06_page-3.pdf", "dir": "Saulwick articles", "saved": "September_6,_1986_(Page_3_of_1.pdf", "id": "2521396093", "paper": "The Age", "on": "6 September 1986", "page": 3, "firm": "Saulwick", "dates": ["1986-08-31"]},
  {"file": "AGB-McNair_Age_1992-11-16_page-3.pdf", "dir": "McNair articles", "saved": "November_16,_1992_(Page_3_of_4.pdf", "id": "2521631819", "paper": "The Age", "on": "16 November 1992", "page": 3, "firm": "AGB McNair", "dates": ["1992-11-04"]},
  {"file": "Saulwick_Age_1994-10-29_page-3.pdf", "dir": "Saulwick articles", "saved": "October_29,_1994_(Page_3_of_26.pdf", "id": "2521974478", "paper": "The Age", "on": "29 October 1994", "page": 3, "firm": "Saulwick", "dates": ["1994-10-26"]},
  {"file": "Saulwick_Age_1980-04-28_page-3.pdf", "dir": "Saulwick articles", "saved": "April_28,_1980_(Page_3_of_38).pdf", "id": "2520784420", "paper": "The Age", "on": "28 April 1980", "page": 3, "firm": "Saulwick", "dates": ["1980-04-13"]},
  {"file": "Saulwick_SMH_1980-04-28_page-1.pdf", "dir": "Saulwick articles", "saved": "April_28,_1980_(Page_1_of_29).pdf", "id": "2525910144", "paper": "The Sydney Morning Herald", "on": "28 April 1980", "page": 1, "firm": "Saulwick", "dates": ["1980-04-13"]},
  {"file": "Saulwick_SMH_1980-04-28_page-8.pdf", "dir": "Saulwick articles", "saved": "April_28,_1980_(Page_8_of_29).pdf", "id": "2525910368", "paper": "The Sydney Morning Herald", "on": "28 April 1980", "page": 8, "firm": "Saulwick", "dates": ["1980-04-13"]},
  {"file": "Saulwick_Age_1981-05-20_page-4.pdf", "dir": "Saulwick articles", "saved": "May_20,_1981_(Page_4_of_62).pdf", "id": "2521202288", "paper": "The Age", "on": "20 May 1981", "page": 4, "firm": "Saulwick", "dates": ["1981-05-03"]},
  {"file": "Saulwick_SMH_1981-05-20_page-11.pdf", "dir": "Saulwick articles", "saved": "May_20,_1981_(Page_11).pdf", "id": "3389384134", "paper": "The Sydney Morning Herald", "on": "20 May 1981", "page": 11, "firm": "Saulwick", "dates": ["1981-05-03"]},
  {"file": "Saulwick_Age_1981-09-09_page-18.pdf", "dir": "Saulwick articles", "saved": "September_9,_1981_(Page_18_of_.pdf", "id": "2521248504", "paper": "The Age", "on": "9 September 1981", "page": 18, "firm": "Saulwick", "dates": ["1981-08-23"]},
  {"file": "Saulwick_SMH_1981-09-09_page-13.pdf", "dir": "Saulwick articles", "saved": "September_9,_1981_(Page_13_of_.pdf", "id": "2526141545", "paper": "The Sydney Morning Herald", "on": "9 September 1981", "page": 13, "firm": "Saulwick", "dates": ["1981-08-23"]},
  {"file": "Saulwick_SMH_1981-12-09_page-13.pdf", "dir": "Saulwick articles", "saved": "December_9,_1981_(Page_13_of_4.pdf", "id": "2526351103", "paper": "The Sydney Morning Herald", "on": "9 December 1981", "page": 13, "firm": "Saulwick", "dates": ["1981-11-22"]},
  {"file": "Saulwick_Age_1981-12-09_page-4.pdf", "dir": "Saulwick articles", "saved": "December_9,_1981_(Page_4_of_68.pdf", "id": "2521331541", "paper": "The Age", "on": "9 December 1981", "page": 4, "firm": "Saulwick", "dates": ["1981-11-22"]},
  {"file": "Saulwick_SMH_1984-11-23_page-6.pdf", "dir": "Saulwick articles", "saved": "November_23,_1984_(Page_6).pdf", "id": "3389433756", "paper": "The Sydney Morning Herald", "on": "23 November 1984", "page": 6, "firm": "Saulwick", "dates": ["1984-11-18"]},
  {"file": "Saulwick_Age_1985-05-07_page-3.pdf", "dir": "Saulwick articles", "saved": "May_7,_1985_(Page_3_of_52).pdf", "id": "2521356597", "paper": "The Age", "on": "7 May 1985", "page": 3, "firm": "Saulwick", "dates": ["1985-04-28"]},
  {"file": "Saulwick_SMH_1985-05-07_page-4.pdf", "dir": "Saulwick articles", "saved": "May_7,_1985_(Page_4_of_45).pdf", "id": "2526455692", "paper": "The Sydney Morning Herald", "on": "7 May 1985", "page": 4, "firm": "Saulwick", "dates": ["1985-04-28"]},
  {"file": "Saulwick_Age_1979-12-01_page-10.pdf", "dir": "Saulwick articles", "saved": "December_1,_1979_(Page_10_of_1.pdf", "id": "2676208347", "paper": "The Age", "on": "1 December 1979", "page": 10, "firm": "Saulwick", "dates": ["1979-11-18"]},
  {"file": "Saulwick_SMH_1985-12-16_page-3.pdf", "dir": "Saulwick articles", "saved": "December_16,_1985_(Page_3_of_5.pdf", "id": "2526278586", "paper": "The Sydney Morning Herald", "on": "16 December 1985", "page": 3, "firm": "Saulwick", "dates": ["1985-11-30"]},
  {"file": "Saulwick_SMH_1986-03-12_page-1.pdf", "dir": "Saulwick articles", "saved": "March_12,_1986_(Page_1_of_62).pdf", "id": "2526528350", "paper": "The Sydney Morning Herald", "on": "12 March 1986", "page": 1, "firm": "Saulwick", "dates": ["1986-03-02"], "ratings": true},
  {"file": "McNair-Anderson_SMH_1977-12-12_page-9.pdf", "dir": "McNair articles", "saved": "December_12,_1977_(Page_9).pdf", "id": "3389345677", "paper": "The Sydney Morning Herald", "on": "12 December 1977", "page": 9, "firm": "McNair Anderson", "dates": ["1977-12-04"]},
  {"file": "McNair-Anderson_Age_1984-11-29_page-15.pdf", "dir": "McNair articles", "saved": "November_29,_1984_(Page_15_of_.pdf", "id": "2564093522", "paper": "The Age", "on": "29 November 1984", "page": 15, "firm": "McNair Anderson", "dates": ["1984-11-25"]},
  {"file": "Saulwick_Age_1979-05-11_page-4.pdf", "dir": "Saulwick articles", "saved": "May_11,_1979_(Page_4_of_39).pdf", "id": "2520843318", "paper": "The Age", "on": "11 May 1979", "page": 4, "firm": "Saulwick", "dates": ["1979-04-22"]},
  {"file": "Saulwick_SMH_1979-05-11_page-2.pdf", "dir": "Saulwick articles", "saved": "May_11,_1979_(Page_2_of_26).pdf", "id": "2525665667", "paper": "The Sydney Morning Herald", "on": "11 May 1979", "page": 2, "firm": "Saulwick", "dates": ["1979-04-22"]},
  {"file": "Saulwick_SMH_1986-03-10_page-5.pdf", "dir": "Saulwick articles", "saved": "March_10,_1986_(Page_5_of_73).pdf", "id": "2526839335", "paper": "The Sydney Morning Herald", "on": "10 March 1986", "page": 5, "firm": "Saulwick", "dates": ["1986-03-02"]},
  {"file": "Saulwick_Age_1979-05-11_page-1.pdf", "dir": "Saulwick articles", "saved": "May_11,_1979_(Page_1_of_39).pdf", "id": "2520843180", "paper": "The Age", "on": "11 May 1979", "page": 1, "firm": "Saulwick", "dates": ["1979-04-22"]},
  {"file": "Saulwick_SMH_1979-05-11_page-1.pdf", "dir": "Saulwick articles", "saved": "May_11,_1979_(Page_1_of_26).pdf", "id": "2525665656", "paper": "The Sydney Morning Herald", "on": "11 May 1979", "page": 1, "firm": "Saulwick", "dates": ["1979-04-22"]},
  {"file": "Saulwick_Age_1986-12-06_page-4.pdf", "dir": "Saulwick articles", "saved": "December_6,_1986_(Page_4_of_22.pdf", "id": "2521293086", "paper": "The Age", "on": "6 December 1986", "page": 4, "firm": "Saulwick", "dates": ["1986-11-30"]},
  {"file": "Saulwick_SMH_1986-12-06_page-2.pdf", "dir": "Saulwick articles", "saved": "December_6,_1986_(Page_2_of_23.pdf", "id": "2526304848", "paper": "The Sydney Morning Herald", "on": "6 December 1986", "page": 2, "firm": "Saulwick", "dates": ["1986-11-30"]},
  {"file": "Saulwick_SMH_1989-09-01_page-2.pdf", "dir": "Saulwick articles", "saved": "September_1,_1989_(Page_2_of_7.pdf", "id": "2526233452", "paper": "The Sydney Morning Herald", "on": "1 September 1989", "page": 2, "firm": "Saulwick", "dates": ["1989-08-30"]},
  {"file": "McNair-Anderson_Sun-Herald_1980-10-12_page-2.pdf", "dir": "McNair articles", "saved": "October_12,_1980_(Page_2_of_17.pdf", "id": "2525871910", "paper": "The Sun-Herald", "on": "12 October 1980", "page": 2, "firm": "McNair Anderson", "dates": ["1980-10-05"]},
  {"file": "Saulwick_Age_1985-11-04_page-3.pdf", "dir": "Saulwick articles", "saved": "November_4,_1985_(Page_3_of_42.pdf", "id": "2521231887", "paper": "The Age", "on": "4 November 1985", "page": 3, "firm": "Saulwick", "dates": ["1985-10-27"]},
  {"file": "Saulwick_Age_1984-11-23_page-15.pdf", "dir": "Saulwick articles", "saved": "November_23,_1984_(Page_15_of_.pdf", "id": "2564092702", "paper": "The Age", "on": "23 November 1984", "page": 15, "firm": "Saulwick", "dates": ["1984-11-18"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-06-15_page-2.pdf", "dir": "McNair articles", "saved": "June_15,_1975_(Page_2_of_86).pdf", "id": "2525855180", "paper": "The Sun-Herald", "on": "15 June 1975", "page": 2, "firm": "McNair Anderson", "dates": ["1975-06-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-07-20_page-2.pdf", "dir": "McNair articles", "saved": "July_19,_1975_(Page_119_of_211.pdf", "id": "2525740604", "paper": "The Sun-Herald", "on": "20 July 1975", "page": 2, "firm": "McNair Anderson", "dates": ["1975-07-15"]},
  {"file": "McNair-Anderson_SMH_1975-11-28_page-10.pdf", "dir": "McNair articles", "saved": "November_28,_1975_(Page_10_of_.pdf", "id": "2525870494", "paper": "The Sydney Morning Herald", "on": "28 November 1975", "page": 10, "firm": "McNair Anderson", "dates": ["1975-11-27"]},
  {"file": "McNair-Anderson_SMH_1977-06-25_page-4.pdf", "dir": "McNair articles", "saved": "June_25,_1977_(Page_4_of_108).pdf", "id": "2525663952", "paper": "The Sydney Morning Herald", "on": "25 June 1977", "page": 4, "firm": "McNair Anderson", "dates": ["1977-06-12"]},
  {"file": "McNair-Anderson_Sun-Herald_1978-10-22_page-24.pdf", "dir": "McNair articles", "saved": "October_22,_1978_(Page_23_of_1.pdf", "id": "2525791160", "paper": "The Sun-Herald", "on": "22 October 1978", "page": 24, "firm": "McNair Anderson", "dates": ["1978-10-15"]},
  {"file": "McNair-Anderson_SMH_1979-04-21_page-2.pdf", "dir": "McNair articles", "saved": "April_21,_1979_(Page_2_of_120).pdf", "id": "2525673351", "paper": "The Sydney Morning Herald", "on": "21 April 1979", "page": 2, "firm": "McNair Anderson", "dates": ["1979-04-15"]},
  {"file": "McNair-Anderson_SMH_1979-08-18_page-1.pdf", "dir": "McNair articles", "saved": "August_18,_1979_(Page_1_of_112.pdf", "id": "2525791685", "paper": "The Sydney Morning Herald", "on": "18 August 1979", "page": 1, "firm": "McNair Anderson", "dates": ["1979-08-12"]},
  {"file": "McNair-Anderson_SMH_1979-10-23_page-10.pdf", "dir": "McNair articles", "saved": "October_23,_1979_(Page_10_of_3.pdf", "id": "2525901764", "paper": "The Sydney Morning Herald", "on": "23 October 1979", "page": 10, "firm": "McNair Anderson", "dates": ["1979-10-14"]},
  {"file": "McNair-Anderson_SMH_1980-05-21_page-3.pdf", "dir": "McNair articles", "saved": "May_21,_1980_(Page_3_of_51).pdf", "id": "2525903954", "paper": "The Sydney Morning Herald", "on": "21 May 1980", "page": 3, "firm": "McNair Anderson", "dates": ["1980-05-11"]},
  {"file": "McNair-Anderson_SMH_1980-05-22_page-9.pdf", "dir": "McNair articles", "saved": "May_22,_1980_(Page_9_of_30).pdf", "id": "2525784948", "paper": "The Sydney Morning Herald", "on": "22 May 1980", "page": 9, "firm": "McNair Anderson", "dates": ["1980-05-11"]},
  {"file": "McNair-Anderson_Sun-Herald_1980-07-20_page-5.pdf", "dir": "McNair articles", "saved": "July_20,_1980_(Page_5_of_128).pdf", "id": "2525791812", "paper": "The Sun-Herald", "on": "20 July 1980", "page": 5, "firm": "McNair Anderson", "dates": ["1980-07-13"]},
  {"file": "Saulwick_Age_1985-06-03_page-3.pdf", "dir": "Saulwick articles", "saved": "June_3,_1985_(Page_3_of_44).pdf", "id": "2521127707", "paper": "The Age", "on": "3 June 1985", "page": 3, "firm": "Saulwick", "dates": ["1985-05-26"]},
  {"file": "Saulwick_SMH_1985-06-03_page-4.pdf", "dir": "Saulwick articles", "saved": "June_3,_1985_(Page_4_of_63).pdf", "id": "2526739222", "paper": "The Sydney Morning Herald", "on": "3 June 1985", "page": 4, "firm": "Saulwick", "dates": ["1985-05-26"]},
  {"file": "Saulwick_Age_1985-07-08_page-3.pdf", "dir": "Saulwick articles", "saved": "July_8,_1985_(Page_3_of_34).pdf", "id": "2521165459", "paper": "The Age", "on": "8 July 1985", "page": 3, "firm": "Saulwick", "dates": ["1985-06-30"]},
  {"file": "Saulwick_Age_1975-07-05_page-1.pdf", "dir": "Saulwick articles", "saved": "July_5,_1975_(Page_1_of_114).pdf", "id": "2520813926", "paper": "The Age", "on": "5 July 1975", "page": 1, "firm": "Saulwick", "dates": ["1975-06-21"]},
  {"file": "Saulwick_Age_1975-07-05_page-10.pdf", "dir": "Saulwick articles", "saved": "July_5,_1975_(Page_10_of_114).pdf", "id": "2520814004", "paper": "The Age", "on": "5 July 1975", "page": 10, "firm": "Saulwick", "dates": ["1975-06-21"]},
  {"file": "Saulwick_SMH_1976-07-08_page-2.pdf", "dir": "Saulwick articles", "saved": "July_8,_1976_(Page_2_of_26).pdf", "id": "2775774879", "paper": "The Sydney Morning Herald", "on": "8 July 1976", "page": 2, "firm": "Saulwick", "dates": ["1976-06-15"]},
  {"file": "Saulwick_SMH_1974-07-20_page-5.pdf", "dir": "Saulwick articles", "saved": "July_20,_1974_(Page_5_of_128).pdf", "id": "2525855324", "paper": "The Sydney Morning Herald", "on": "20 July 1974", "page": 5, "firm": "Saulwick", "dates": ["1974-07-07"]},
  {"file": "Saulwick_SMH_1980-10-17_page-1.pdf", "dir": "Saulwick articles", "saved": "October_17,_1980_(Page_1_of_39.pdf", "id": "2525786718", "paper": "The Sydney Morning Herald", "on": "17 October 1980", "page": 1, "firm": "Saulwick", "dates": ["1980-10-12"]},
  {"file": "Saulwick_Age_1986-07-05_page-5.pdf", "dir": "Saulwick articles", "saved": "July_5,_1986_(Page_5_of_206).pdf", "id": "2521083324", "paper": "The Age", "on": "5 July 1986", "page": 5, "firm": "Saulwick", "dates": ["1986-06-29"]},
  {"file": "AGB-McNair_Age_1995-01-30_page-1.pdf", "dir": "McNair articles", "saved": "January_30,_1995_(Page_1_of_33.pdf", "id": "2521500717", "paper": "The Age", "on": "30 January 1995", "page": 1, "firm": "AGB McNair", "dates": ["1995-01-28"]},
  {"file": "AGB-McNair_Age_1995-03-16_page-4.pdf", "dir": "McNair articles", "saved": "March_16,_1995_(Page_4_of_76).pdf", "id": "2521688699", "paper": "The Age", "on": "16 March 1995", "page": 4, "firm": "AGB McNair", "dates": ["1995-03-11"]},
  {"file": "AGB-McNair_Age_1995-07-04_page-1.pdf", "dir": "McNair articles", "saved": "July_4,_1995_(Page_1_of_49).pdf", "id": "2521998050", "paper": "The Age", "on": "4 July 1995", "page": 1, "firm": "AGB McNair", "dates": ["1995-07-01"]},
  {"file": "AGB-McNair_Age_1995-07-18_page-2_scan.pdf", "dir": "McNair articles", "saved": "July_18,_1995_(Page_2_of_47).pdf", "id": "2521579449", "paper": "The Age", "on": "18 July 1995", "page": 2, "firm": "AGB McNair", "dates": ["1995-07-15"]},
  {"file": "AGB-McNair_SMH_1995-08-29_page-1.pdf", "dir": "McNair articles", "saved": "August_29,_1995_(Page_1_of_65).pdf", "id": "2527566653", "paper": "The Sydney Morning Herald", "on": "29 August 1995", "page": 1, "firm": "AGB McNair", "dates": ["1995-08-26"]},
  {"file": "AGB-McNair_SMH_1995-09-26_page-2.pdf", "dir": "McNair articles", "saved": "September_26,_1995_(Page_2_of_.pdf", "id": "2527399080", "paper": "The Sydney Morning Herald", "on": "26 September 1995", "page": 2, "firm": "AGB McNair", "dates": ["1995-09-23"]},
  {"file": "AGB-McNair_Age_1995-10-24_page-7.pdf", "dir": "McNair articles", "saved": "October_24,_1995_(Page_7_of_56.pdf", "id": "2521855881", "paper": "The Age", "on": "24 October 1995", "page": 7, "firm": "AGB McNair", "dates": ["1995-10-21"]},
  {"file": "AGB-McNair_Age_1994-01-17_page-3.pdf", "dir": "McNair articles", "saved": "January_17,_1994_(Page_3_of_35.pdf", "id": "2521553472", "paper": "The Age", "on": "17 January 1994", "page": 3, "firm": "AGB McNair", "dates": ["1994-01-05"]},
  {"file": "AGB-McNair_SMH_1994-01-31_page-2.pdf", "dir": "McNair articles", "saved": "January_31,_1994_(Page_2_of_64.pdf", "id": "2527880088", "paper": "The Sydney Morning Herald", "on": "31 January 1994", "page": 2, "firm": "AGB McNair", "dates": ["1994-01-15"]},
  {"file": "AGB-McNair_SMH_1994-03-02_page-2.pdf", "dir": "McNair articles", "saved": "March_2,_1994_(Page_2).pdf", "id": "3389757474", "paper": "The Sydney Morning Herald", "on": "2 March 1994", "page": 2, "firm": "AGB McNair", "dates": ["1994-02-16"], "ratings": true},
  {"file": "AGB-McNair_SMH_1994-08-29_page-1.pdf", "dir": "McNair articles", "saved": "August_29,_1994_(Page_1_of_74).pdf", "id": "2527721015", "paper": "The Sydney Morning Herald", "on": "29 August 1994", "page": 1, "firm": "AGB McNair", "dates": ["1994-08-17"]},
  {"file": "AGB-McNair_Age_1994-09-12_page-5.pdf", "dir": "McNair articles", "saved": "September_12,_1994_(Page_5_of_.pdf", "id": "2521911277", "paper": "The Age", "on": "12 September 1994", "page": 5, "firm": "AGB McNair", "dates": ["1994-08-31"]},
  {"file": "AGB-McNair_Age_1994-10-24_page-1_scan.pdf", "dir": "McNair articles", "saved": "October_24,_1994_(Page_1_of_45.pdf", "id": "2521637247", "paper": "The Age", "on": "24 October 1994", "page": 1, "firm": "AGB McNair", "dates": ["1994-10-15"]},
  {"file": "AGB-McNair_Age_1993-03-13_page-1.pdf", "dir": "McNair articles", "saved": "March_13,_1993_(Page_1_of_199).pdf", "id": "2521744961", "paper": "The Age", "on": "13 March 1993", "page": 1, "firm": "AGB McNair", "dates": ["1993-03-11"]},
  {"file": "AGB-McNair_SMH_1993-08-18_page-2.pdf", "dir": "McNair articles", "saved": "August_18,_1993_(Page_2_of_68).pdf", "id": "2527432803", "paper": "The Sydney Morning Herald", "on": "18 August 1993", "page": 2, "firm": "AGB McNair", "dates": ["1993-08-03"]},
  {"file": "AGB-McNair_Age_1993-09-29_page-5_scan.pdf", "dir": "McNair articles", "saved": "September_29,_1993_(Page_5_of_.pdf", "id": "2521743238", "paper": "The Age", "on": "29 September 1993", "page": 5, "firm": "AGB McNair", "dates": ["1993-09-29"]},
  {"file": "AGB-McNair_SMH_1992-06-29_page-1.pdf", "dir": "McNair articles", "saved": "June_29,_1992_(Page_1_of_69).pdf", "id": "2527617961", "paper": "The Sydney Morning Herald", "on": "29 June 1992", "page": 1, "firm": "AGB McNair", "dates": ["1992-06-17"]},
  {"file": "AGB-McNair_Age_1993-01-19_page-4_scan.pdf", "dir": "McNair articles", "saved": "January_19,_1993_(Page_4_of_42.pdf", "id": "2521791762", "paper": "The Age", "on": "19 January 1993", "page": 4, "firm": "AGB McNair", "dates": ["1992-12-30", "1992-12-19"]},
  {"file": "Quadrant_SMH_1988-11-12_page-4_scan.pdf", "dir": "Quadrant articles", "saved": "November_12,_1988_(Page_4_of_3.pdf", "id": "2526433006", "paper": "The Sydney Morning Herald", "on": "12 November 1988", "page": 4, "firm": "Quadrant", "dates": ["1988-11-06"]},
  {"file": "Spectrum_Sun-Herald_1983-02-20_page-2.pdf", "dir": "Spectrum articles", "saved": "February_20,_1983_(Page_2).pdf", "id": "3389406047", "paper": "The Sun-Herald", "on": "20 February 1983", "page": 2, "firm": "Spectrum", "dates": ["1983-02-16"]},
  {"file": "Spectrum_Sun-Herald_1983-02-20_page-2.pdf", "dir": "Spectrum articles", "saved": "February_20,_1983_(Page_2).pdf", "id": "3389406047", "paper": "The Sun-Herald", "on": "20 February 1983", "page": 2, "firm": "McNair Anderson", "dates": ["1983-02-13"]},
  {"file": "Spectrum_Age_1983-03-05_page-14.pdf", "dir": "Spectrum articles", "saved": "March_5,_1983_(Page_14_of_137).pdf", "id": "2521211801", "paper": "The Age", "on": "5 March 1983", "page": 14, "firm": "Spectrum", "dates": ["1983-03-02"]},
  {"file": "Spectrum_Age_1984-11-08_page-18.pdf", "dir": "Spectrum articles", "saved": "November_8,_1984_(Page_18_of_6.pdf", "id": "2521126588", "paper": "The Age", "on": "8 November 1984", "page": 18, "firm": "Spectrum", "dates": ["1984-11-04"]},
  {"file": "Spectrum_Age_1984-12-01_page-1.pdf", "dir": "Spectrum articles", "saved": "December_1,_1984_(Page_1_of_23.pdf", "id": "2521223055", "paper": "The Age", "on": "1 December 1984", "page": 1, "firm": "Spectrum", "dates": ["1984-11-25"]},
  {"file": "Saulwick_Age_1984-08-11_page-3.pdf", "dir": "Saulwick articles", "saved": "August_11,_1984_(Page_3_of_178.pdf", "id": "2521133977", "paper": "The Age", "on": "11 August 1984", "page": 3, "firm": "Saulwick", "dates": ["1984-07-29"]},
  {"file": "Saulwick_Age_1984-11-02_page-10.pdf", "dir": "Saulwick articles", "saved": "November_2,_1984_(Page_10_of_5.pdf", "id": "2521211514", "paper": "The Age", "on": "2 November 1984", "page": 10, "firm": "Saulwick", "dates": ["1984-10-28"]},
  {"file": "Saulwick_Age_1984-11-03_page-13.pdf", "dir": "Saulwick articles", "saved": "November_3,_1984_(Page_13_of_1.pdf", "id": "2521416226", "paper": "The Age", "on": "3 November 1984", "page": 13, "firm": "Saulwick", "dates": ["1984-10-28"], "ratings": true},
  {"file": "Saulwick_Age_1984-11-30_page-1.pdf", "dir": "Saulwick articles", "saved": "November_30,_1984_(Page_1_of_6.pdf", "id": "2563062289", "paper": "The Age", "on": "30 November 1984", "page": 1, "firm": "Saulwick", "dates": ["1984-11-25"]},
  {"file": "Saulwick_Age_1987-03-10_page-3.pdf", "dir": "Saulwick articles", "saved": "March_10,_1987_(Page_3_of_60).pdf", "id": "2521233832", "paper": "The Age", "on": "10 March 1987", "page": 3, "firm": "Saulwick", "dates": ["1987-02-28"], "ratings": true},
  {"file": "Saulwick_Age_1987-06-12_page-6.pdf", "dir": "Saulwick articles", "saved": "June_12,_1987_(Page_6_of_113).pdf", "id": "2521217900", "paper": "The Age", "on": "12 June 1987", "page": 6, "firm": "Saulwick", "dates": ["1987-06-11"]},
  {"file": "Saulwick_Age_1987-06-18_page-1.pdf", "dir": "Saulwick articles", "saved": "June_18,_1987_(Page_1_of_66).pdf", "id": "2521129203", "paper": "The Age", "on": "18 June 1987", "page": 1, "firm": "Saulwick", "dates": ["1987-06-17"]},
  {"file": "Saulwick_Age_1987-06-25_page-17.pdf", "dir": "Saulwick articles", "saved": "June_25,_1987_(Page_17_of_70).pdf", "id": "2521169513", "paper": "The Age", "on": "25 June 1987", "page": 17, "firm": "Saulwick", "dates": ["1987-06-24"]},
  {"file": "Saulwick_Age_1987-06-25_page-1.pdf", "dir": "Saulwick articles", "saved": "June_25,_1987_(Page_1_of_70).pdf", "id": "2521169449", "paper": "The Age", "on": "25 June 1987", "page": 1, "firm": "Saulwick", "dates": ["1987-06-24"]},
  {"file": "Saulwick_Age_1987-07-09_page-1.pdf", "dir": "Saulwick articles", "saved": "July_9,_1987_(Page_1_of_64).pdf", "id": "2521315548", "paper": "The Age", "on": "9 July 1987", "page": 1, "firm": "Saulwick", "dates": ["1987-07-08"]},
  {"file": "Saulwick_Age_1987-07-11_page-5.pdf", "dir": "Saulwick articles", "saved": "July_11,_1987_(Page_5_of_220).pdf", "id": "2521199406", "paper": "The Age", "on": "11 July 1987", "page": 5, "firm": "Saulwick", "dates": ["1987-07-10"]},
  {"file": "Saulwick_SMH_1988-12-02_page-4_scan.pdf", "dir": "Saulwick articles", "saved": "December_2,_1988_(Page_4_of_79.pdf", "id": "2526401431", "paper": "The Sydney Morning Herald", "on": "2 December 1988", "page": 4, "firm": "Saulwick", "dates": ["1988-11-30"]},
  {"file": "Saulwick_Age_1989-11-03_page-1.pdf", "dir": "Saulwick articles", "saved": "November_3,_1989_(Page_1_of_54.pdf", "id": "2521139190", "paper": "The Age", "on": "3 November 1989", "page": 1, "firm": "Saulwick", "dates": ["1989-11-01"]},
  {"file": "Saulwick_SMH_1990-03-12_page-7_scan.pdf", "dir": "Saulwick articles", "saved": "March_12,_1990_(Page_7_of_81).pdf", "id": "2523191634", "paper": "The Sydney Morning Herald", "on": "12 March 1990", "page": 7, "firm": "Saulwick", "dates": ["1990-03-09"]},
  {"file": "Saulwick_SMH_1990-03-24_page-11.pdf", "dir": "Saulwick articles", "saved": "March_24,_1990_(Page_11_of_281.pdf", "id": "2523258499", "paper": "The Sydney Morning Herald", "on": "24 March 1990", "page": 11, "firm": "Saulwick", "dates": ["1990-03-23"]},
  {"file": "Saulwick_Age_1990-08-25_page-16.pdf", "dir": "Saulwick articles", "saved": "August_25,_1990_(Page_16_of_26.pdf", "id": "2521242908", "paper": "The Age", "on": "25 August 1990", "page": 16, "firm": "Saulwick", "dates": ["1990-08-22"]},
  {"file": "Saulwick_Age_1990-09-07_page-10.pdf", "dir": "Saulwick articles", "saved": "September_7,_1990_(Page_10_of_.pdf", "id": "2521400126", "paper": "The Age", "on": "7 September 1990", "page": 10, "firm": "Saulwick", "dates": ["1990-09-06"]},
  {"file": "Saulwick_SMH_1990-11-02_page-2_scan.pdf", "dir": "Saulwick articles", "saved": "November_2,_1990_(Page_2_of_71.pdf", "id": "2523210258", "paper": "The Sydney Morning Herald", "on": "2 November 1990", "page": 2, "firm": "Saulwick", "dates": ["1990-10-31"]},
  {"file": "Saulwick_Age_1990-11-02_page-1.pdf", "dir": "Saulwick articles", "saved": "November_2,_1990_(Page_1_of_58.pdf", "id": "2521402694", "paper": "The Age", "on": "2 November 1990", "page": 1, "firm": "Saulwick", "dates": ["1990-10-31"]},
  {"file": "Saulwick_Age_1991-06-24_page-6_scan.pdf", "dir": "Saulwick articles", "saved": "June_24,_1991_(Page_6_of_37).pdf", "id": "2521545007", "paper": "The Age", "on": "24 June 1991", "page": 6, "firm": "Saulwick", "dates": ["1991-06-19"]},
  {"file": "Saulwick_SMH_1991-07-22_page-2_scan.pdf", "dir": "Saulwick articles", "saved": "July_22,_1991_(Page_2_of_64).pdf", "id": "2527430664", "paper": "The Sydney Morning Herald", "on": "22 July 1991", "page": 2, "firm": "Saulwick", "dates": ["1991-07-17"]},
  {"file": "Saulwick_Age_1991-07-22_page-16.pdf", "dir": "Saulwick articles", "saved": "July_22,_1991_(Page_16_of_44).pdf", "id": "2521876297", "paper": "The Age", "on": "22 July 1991", "page": 16, "firm": "Saulwick", "dates": ["1991-07-17"]},
  {"file": "Saulwick_SMH_1991-09-17_page-2.pdf", "dir": "Saulwick articles", "saved": "September_17,_1991_(Page_2_of_.pdf", "id": "2526922211", "paper": "The Sydney Morning Herald", "on": "17 September 1991", "page": 2, "firm": "Saulwick", "dates": ["1991-09-12"], "ratings": true},
  {"file": "Saulwick_Age_1992-02-04_page-1.pdf", "dir": "Saulwick articles", "saved": "February_4,_1992_(Page_1_of_36.pdf", "id": "2521984164", "paper": "The Age", "on": "4 February 1992", "page": 1, "firm": "Saulwick", "dates": ["1992-01-30"], "ratings": true},
  {"file": "Saulwick_Age_1992-04-07_page-1.pdf", "dir": "Saulwick articles", "saved": "April_7,_1992_(Page_1_of_40).pdf", "id": "2521549673", "paper": "The Age", "on": "7 April 1992", "page": 1, "firm": "Saulwick", "dates": ["1992-04-03"]},
  {"file": "Saulwick_SMH_1992-04-07_page-1.pdf", "dir": "Saulwick articles", "saved": "April_7,_1992_(Page_1_of_47).pdf", "id": "2527750775", "paper": "The Sydney Morning Herald", "on": "7 April 1992", "page": 1, "firm": "Saulwick", "dates": ["1992-04-03"]},
  {"file": "Saulwick_Age_1992-07-06_page-1.pdf", "dir": "Saulwick articles", "saved": "July_6,_1992_(Page_1_of_37).pdf", "id": "2521681901", "paper": "The Age", "on": "6 July 1992", "page": 1, "firm": "Saulwick", "dates": ["1992-07-02"]},
  {"file": "Saulwick_SMH_1992-09-08_page-2.pdf", "dir": "Saulwick articles", "saved": "September_8,_1992_(Page_2_of_4.pdf", "id": "2527619140", "paper": "The Sydney Morning Herald", "on": "8 September 1992", "page": 2, "firm": "Saulwick", "dates": ["1992-09-03"]},
  {"file": "Saulwick_SMH_1992-11-02_page-1_scan.pdf", "dir": "Saulwick articles", "saved": "November_2,_1992_(Page_1_of_67.pdf", "id": "3174017158", "paper": "The Sydney Morning Herald", "on": "2 November 1992", "page": 1, "firm": "Saulwick", "dates": ["1992-10-29"]},
  {"file": "Saulwick_Age_1992-11-03_page-4.pdf", "dir": "Saulwick articles", "saved": "November_3,_1992_(Page_4_of_42.pdf", "id": "2521742133", "paper": "The Age", "on": "3 November 1992", "page": 4, "firm": "Saulwick", "dates": ["1992-10-29"], "ratings": true},
  {"file": "Saulwick_SMH_1992-12-23_page-1_scan.pdf", "dir": "Saulwick articles", "saved": "December_23,_1992_(Page_1_of_3.pdf", "id": "3174012065", "paper": "The Sydney Morning Herald", "on": "23 December 1992", "page": 1, "firm": "Saulwick", "dates": ["1992-12-21"]},
  {"file": "Saulwick_Age_1993-02-12_page-1.pdf", "dir": "Saulwick articles", "saved": "February_12,_1993_(Page_1_of_5.pdf", "id": "2521984816", "paper": "The Age", "on": "12 February 1993", "page": 1, "firm": "Saulwick", "dates": ["1993-02-10"]},
  {"file": "Saulwick_Age_1993-05-04_page-6.pdf", "dir": "Saulwick articles", "saved": "May_4,_1993_(Page_6_of_54).pdf", "id": "2521903692", "paper": "The Age", "on": "4 May 1993", "page": 6, "firm": "Saulwick", "dates": ["1993-04-28"], "ratings": true},
  {"file": "Saulwick_Age_1993-06-07_page-1.pdf", "dir": "Saulwick articles", "saved": "June_7,_1993_(Page_1_of_52).pdf", "id": "2521950024", "paper": "The Age", "on": "7 June 1993", "page": 1, "firm": "Saulwick", "dates": ["1993-06-02"]},
  {"file": "Saulwick_Age_1993-06-08_page-7.pdf", "dir": "Saulwick articles", "saved": "June_8,_1993_(Page_7_of_53).pdf", "id": "2521558731", "paper": "The Age", "on": "8 June 1993", "page": 7, "firm": "Saulwick", "dates": ["1993-06-02"], "ratings": true},
  {"file": "Saulwick_Age_1993-07-05_page-6.pdf", "dir": "Saulwick articles", "saved": "July_5,_1993_(Page_6_of_35).pdf", "id": "2521682579", "paper": "The Age", "on": "5 July 1993", "page": 6, "firm": "Saulwick", "dates": ["1993-06-30"]},
  {"file": "Saulwick_Age_1993-11-02_page-1.pdf", "dir": "Saulwick articles", "saved": "November_2,_1993_(Page_1_of_44.pdf", "id": "2521742511", "paper": "The Age", "on": "2 November 1993", "page": 1, "firm": "Saulwick", "dates": ["1993-10-27"]},
  {"file": "Saulwick_Age_1993-12-07_page-4.pdf", "dir": "Saulwick articles", "saved": "December_7,_1993_(Page_4_of_50.pdf", "id": "2521557655", "paper": "The Age", "on": "7 December 1993", "page": 4, "firm": "Saulwick", "dates": ["1993-12-01"]},
  {"file": "Saulwick_SMH_1994-04-04_page-4.pdf", "dir": "Saulwick articles", "saved": "April_4,_1994_(Page_4_of_61).pdf", "id": "2527431969", "paper": "The Sydney Morning Herald", "on": "4 April 1994", "page": 4, "firm": "Saulwick", "dates": ["1994-03-30"], "ratings": true},
  {"file": "Saulwick_SMH_1994-12-03_page-1_scan.pdf", "dir": "Saulwick articles", "saved": "December_3,_1994_(Page_1_of_33.pdf", "id": "2526904087", "paper": "The Sydney Morning Herald", "on": "3 December 1994", "page": 1, "firm": "Saulwick", "dates": ["1994-11-30"], "ratings": true},
  {"file": "McNair-Anderson_Sun-Herald_1973-07-29_page-2.pdf", "dir": "McNair articles", "saved": "July_29,_1973_(Page_2_of_103).pdf", "id": "3178195682", "paper": "The Sun-Herald", "on": "29 July 1973", "page": 2, "firm": "McNair Anderson", "dates": ["1973-07-15"]},
  {"file": "McNair-Anderson_SMH_1973-07-30_page-10.pdf", "dir": "McNair articles", "saved": "July_30,_1973_(Page_10_of_29).pdf", "id": "3178180141", "paper": "The Sydney Morning Herald", "on": "30 July 1973", "page": 10, "firm": "McNair Anderson", "dates": ["1973-07-15"]},
  {"file": "McNair-Anderson_SMH_1973-10-22_page-12.pdf", "dir": "McNair articles", "saved": "October_22,_1973_(Page_12).pdf", "id": "3389320183", "paper": "The Sydney Morning Herald", "on": "22 October 1973", "page": 12, "firm": "McNair Anderson", "dates": ["1973-09-15", "1973-10-15"]},
  {"file": "McNair-Anderson_SMH_1974-05-13_page-11.pdf", "dir": "McNair articles", "saved": "May_13,_1974_(Page_11_of_31).pdf", "id": "2525792592", "paper": "The Sydney Morning Herald", "on": "13 May 1974", "page": 11, "firm": "McNair Anderson", "dates": ["1974-05-05"]},
  {"file": "McNair-Anderson_Sun-Herald_1974-07-28_page-25.pdf", "dir": "McNair articles", "saved": "July_28,_1974_(Page_25_of_95).pdf", "id": "2525853583", "paper": "The Sun-Herald", "on": "28 July 1974", "page": 25, "firm": "McNair Anderson", "dates": ["1974-07-14"]},
  {"file": "McNair-Anderson_Sun-Herald_1974-08-18_page-1.pdf", "dir": "McNair articles", "saved": "August_18,_1974_(Page_1_of_103.pdf", "id": "2525853240", "paper": "The Sun-Herald", "on": "18 August 1974", "page": 1, "firm": "McNair Anderson", "dates": ["1974-08-11"]},
  {"file": "McNair-Anderson_Sun-Herald_1974-09-22_page-2.pdf", "dir": "McNair articles", "saved": "September_22,_1974_(Page_2_of_.pdf", "id": "2525890717", "paper": "The Sun-Herald", "on": "22 September 1974", "page": 2, "firm": "McNair Anderson", "dates": ["1974-09-15"], "ratings": true},
  {"file": "McNair-Anderson_Sun-Herald_1975-08-17_page-29.pdf", "dir": "McNair articles", "saved": "August_17,_1975_(Page_29_of_11.pdf", "id": "2525855920", "paper": "The Sun-Herald", "on": "17 August 1975", "page": 29, "firm": "McNair Anderson", "dates": ["1975-08-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1977-02-20_page-2.pdf", "dir": "McNair articles", "saved": "February_20,_1977_(Page_2_of_1.pdf", "id": "2526038590", "paper": "The Sun-Herald", "on": "20 February 1977", "page": 2, "firm": "McNair Anderson", "dates": ["1977-02-13"]},
  {"file": "McNair-Anderson_Sun-Herald_1978-08-20_page-33.pdf", "dir": "McNair articles", "saved": "August_20,_1978_(Page_33_of_16.pdf", "id": "2525759227", "paper": "The Sun-Herald", "on": "20 August 1978", "page": 33, "firm": "McNair Anderson", "dates": ["1978-08-13"]},
  {"file": "McNair-Anderson_SMH_1980-06-24_page-15.pdf", "dir": "McNair articles", "saved": "June_24,_1980_(Page_15_of_34).pdf", "id": "2525824795", "paper": "The Sydney Morning Herald", "on": "24 June 1980", "page": 15, "firm": "McNair Anderson", "dates": ["1980-06-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1980-09-21_page-2_scan.pdf", "dir": "McNair articles", "saved": "September_21,_1980_(Page_2_of_.pdf", "id": "2525828985", "paper": "The Sun-Herald", "on": "21 September 1980", "page": 2, "firm": "McNair Anderson", "dates": ["1980-09-14"]},
  {"file": "ANOP_Age_1977-12-12_page-15.pdf", "dir": "ANOP articles", "saved": "December_12,_1977_(Page_15_of_.pdf", "id": "2676189057", "paper": "The Age", "on": "12 December 1977", "page": 15, "firm": "ANOP", "dates": ["1977-12-02"]},
  {"file": "AGB-McNair_Age_1990-02-23_page-15.pdf", "dir": "McNair articles", "saved": "February_23,_1990_(Page_15_of_.pdf", "id": "2521222620", "paper": "The Age", "on": "23 February 1990", "page": 15, "firm": "AGB McNair", "dates": ["1990-02-17"]},
  {"file": "AGB-McNair_SMH_1994-01-17_page-3_scan.pdf", "dir": "McNair articles", "saved": "January_17,_1994_(Page_3_of_56.pdf", "id": "2527718367", "paper": "The Sydney Morning Herald", "on": "17 January 1994", "page": 3, "firm": "AGB McNair", "dates": ["1994-01-05"]},
  {"file": "AGB-McNair_Age_1994-01-31_page-1_scan.pdf", "dir": "McNair articles", "saved": "January_31,_1994_(Page_1_of_34.pdf", "id": "2521491772", "paper": "The Age", "on": "31 January 1994", "page": 1, "firm": "AGB McNair", "dates": ["1994-01-15"]},
  {"file": "AGB-McNair_Age_1994-01-31_page-6.pdf", "dir": "McNair articles", "saved": "January_31,_1994_(Page_6_of_34.pdf", "id": "2521491464", "paper": "The Age", "on": "31 January 1994", "page": 6, "firm": "AGB McNair", "dates": ["1994-01-15"]},
  {"file": "AGB-McNair_SMH_1994-06-20_page-3.pdf", "dir": "McNair articles", "saved": "June_20,_1994_(Page_3_of_68).pdf", "id": "2527398710", "paper": "The Sydney Morning Herald", "on": "20 June 1994", "page": 3, "firm": "AGB McNair", "dates": ["1994-06-08"]},
  {"file": "AGB-McNair_SMH_1994-10-24_page-2.pdf", "dir": "McNair articles", "saved": "October_24,_1994_(Page_2_of_68.pdf", "id": "2527588027", "paper": "The Sydney Morning Herald", "on": "24 October 1994", "page": 2, "firm": "AGB McNair", "dates": ["1994-10-15"], "ratings": true},
  {"file": "AGB-McNair_Age_1995-02-14_page-1_scan.pdf", "dir": "McNair articles", "saved": "February_14,_1995_(Page_1_of_5.pdf", "id": "2521853166", "paper": "The Age", "on": "14 February 1995", "page": 1, "firm": "AGB McNair", "dates": ["1995-02-12"]},
  {"file": "AGB-McNair_SMH_1995-05-09_page-2_scan.pdf", "dir": "McNair articles", "saved": "May_9,_1995_(Page_2_of_63).pdf", "id": "2527632364", "paper": "The Sydney Morning Herald", "on": "9 May 1995", "page": 2, "firm": "AGB McNair", "dates": ["1995-05-07"]},
  {"file": "AGB-McNair_Age_1995-06-06_page-2_scan.pdf", "dir": "McNair articles", "saved": "June_6,_1995_(Page_2_of_50).pdf", "id": "2521536608", "paper": "The Age", "on": "6 June 1995", "page": 2, "firm": "AGB McNair", "dates": ["1995-06-04"]},
  {"file": "AGB-McNair_Age_1995-06-22_page-2.pdf", "dir": "McNair articles", "saved": "June_22,_1995_(Page_2_of_76).pdf", "id": "2521688602", "paper": "The Age", "on": "22 June 1995", "page": 2, "firm": "AGB McNair", "dates": ["1995-06-18"], "ratings": true},
  {"file": "AGB-McNair_Age_1995-10-10_page-3.pdf", "dir": "McNair articles", "saved": "October_10,_1995_(Page_3_of_46.pdf", "id": "2521749177", "paper": "The Age", "on": "10 October 1995", "page": 3, "firm": "AGB McNair", "dates": ["1995-10-08"]},
  {"file": "AGB-McNair_SMH_1995-10-24_page-6_scan.pdf", "dir": "McNair articles", "saved": "October_24,_1995_(Page_6_of_61.pdf", "id": "2527399179", "paper": "The Sydney Morning Herald", "on": "24 October 1995", "page": 6, "firm": "AGB McNair", "dates": ["1995-10-22"]},
  {"file": "AGB-McNair_SMH_1995-11-21_page-2_scan.pdf", "dir": "McNair articles", "saved": "November_21,_1995_(Page_2_of_6.pdf", "id": "2526886780", "paper": "The Sydney Morning Herald", "on": "21 November 1995", "page": 2, "firm": "AGB McNair", "dates": ["1995-11-18"]},
  {"file": "Spectrum_Age_1983-02-28_page-3.pdf", "dir": "Spectrum articles", "saved": "February_28,_1983_(Page_3_of_2.pdf", "id": "2521249888", "paper": "The Age", "on": "28 February 1983", "page": 3, "firm": "Spectrum", "dates": ["1983-02-23"]},
  {"file": "Spectrum_SMH_1984-11-30_page-1.pdf", "dir": "Spectrum articles", "saved": "November_30,_1984_(Page_1).pdf", "id": "3389433238", "paper": "The Sydney Morning Herald", "on": "30 November 1984", "page": 1, "firm": "Spectrum", "dates": ["1984-11-25"]},
  {"file": "Spectrum_SMH_1984-11-30_page-1.pdf", "dir": "Spectrum articles", "saved": "November_30,_1984_(Page_1).pdf", "id": "3389433238", "paper": "The Sydney Morning Herald", "on": "30 November 1984", "page": 1, "firm": "McNair Anderson", "dates": ["1984-11-25"]},
  {"file": "Spectrum_SMH_1984-11-30_page-1.pdf", "dir": "Spectrum articles", "saved": "November_30,_1984_(Page_1).pdf", "id": "3389433238", "paper": "The Sydney Morning Herald", "on": "30 November 1984", "page": 1, "firm": "Saulwick", "dates": ["1984-11-25"]},
  {"file": "AGB-McNair_SMH_1990-03-26_page-33.pdf", "dir": "McNair articles", "saved": "March_26,_1990_(Page_33_of_82).pdf", "id": "2523218678", "paper": "The Sydney Morning Herald", "on": "26 March 1990", "page": 33, "firm": "AGB McNair", "dates": ["1990-03-22"]},
  {"file": "AGB-McNair_Age_1992-03-24_page-3.pdf", "dir": "McNair articles", "saved": "March_24,_1992_(Page_3_of_40).pdf", "id": "2521631315", "paper": "The Age", "on": "24 March 1992", "page": 3, "firm": "AGB McNair", "dates": ["1992-03-11"]},
  {"file": "Saulwick_Age_1987-03-28_page-1.pdf", "dir": "Saulwick articles", "saved": "March_28,_1987_(Page_1_of_234).pdf", "id": "2521182351", "paper": "The Age", "on": "28 March 1987", "page": 1, "firm": "Saulwick", "dates": ["1987-03-22"]},
  {"file": "Saulwick_Age_1987-04-01_page-1.pdf", "dir": "Saulwick articles", "saved": "April_1,_1987_(Page_1_of_102).pdf", "id": "2521153394", "paper": "The Age", "on": "1 April 1987", "page": 1, "firm": "Saulwick", "dates": ["1987-03-22", "1987-03-29"]}
];
/* firm, the date on file, then what the page prints */
const FACTS = [
  ["McNair Anderson", "1973-12-15", { start: "1973-12-01", end: "1973-12-09", sample: 1917, evidence: "SMH, 21 December 1973: 1,917 people, 'over the first two weekends of December'" }],
  ["McNair Anderson", "1974-02-15", { start: "1974-02-02", end: "1974-02-10", sample: 1778, evidence: "The Sun-Herald, 24 February 1974: 1,778 people, 'over the first two weekends of the month'" }],
  ["McNair Anderson", "1974-08-15", { start: "1974-08-03", end: "1974-08-11", sample: 1914, evidence: "The Sun-Herald, 18 August 1974: 1,914 people, 'over the past two weekends'" }],
  ["McNair Anderson", "1974-12-15", { start: "1974-11-30", end: "1974-12-08", published: "1974-12-15", evidence: "The Sun-Herald, 15 December 1974: 'taken on the last two week ends', the second after the Queensland election" }],
  ["AGB McNair", "1993-03-06", { sample: 2000, evidence: "SMH, 11 March 1993: 'The AGB McNair survey of 2,000 people'" }],
  ["Quadrant", "1991-12-22", { start: "1991-12-20", end: "1991-12-21", sample: 1234, evidence: "SMH, 23 December 1991: '1,234 voters in five capital cities, taken on Friday and Saturday'" }],
  ["Saulwick", "1974-08-15", { start: "1974-08-03", end: "1974-08-04", published: "1974-08-17", evidence: "SMH, 17 August 1974: taken 'two weekends ago'" }],
  ["Saulwick", "1974-09-15", { start: "1974-09-07", end: "1974-09-08", published: "1974-09-28", evidence: "The Age, 28 September 1974: 'three weekends ago, nine days before the Federal Budget'" }],
  ["Saulwick", "1974-10-06", { start: "1974-10-05", end: "1974-10-06", published: "1974-10-19", evidence: "SMH, 19 October 1974: 'conducted two weekends ago'" }],
  ["Saulwick", "1975-08-24", { start: "1975-08-23", end: "1975-08-24", published: "1975-09-06", evidence: "The Age, 6 September 1975: taken on the weekend after the Budget" }],
  ["Saulwick", "1976-09-19", { start: "1976-09-18", end: "1976-09-19", published: "1976-10-02", evidence: "SMH, 2 October 1976: the weekend of September 18-19" }],
  ["Saulwick", "1976-11-21", { start: "1976-11-20", end: "1976-11-21", published: "1976-12-04", evidence: "The Age, 4 December 1976: the weekend of November 20-21" }],
  ["Saulwick", "1977-11-27", { start: "1977-11-26", end: "1977-11-27", published: "1977-11-30", evidence: "SMH, 30 November 1977: 'taken last weekend'" }],
  /* the eve-of-election row: its weekend interviews plus 228 re-interviewed on Wednesday 7 December, so the end stays */
  ["Saulwick", "1977-12-07", { start: "1977-12-03", end: "1977-12-07", evidence: "SMH, 7 December 1977: the first interviews were 'last weekend'; The Age, 9 December 1977, adds Wednesday's re-interviews" }],
  ["Saulwick", "1978-11-19", { start: "1978-11-18", end: "1978-11-19", published: "1978-12-02", evidence: "SMH, 2 December 1978: 1,993 people on the weekend of November 18-19" }],
  ["Saulwick", "1976-04-04", {"start": "1976-04-03", "end": "1976-04-04", "published": "1976-04-21", "evidence": "SMH, 21 April 1976: taken on the weekend of April 3-4"}],
  ["Saulwick", "1979-09-16", {"start": "1979-09-15", "end": "1979-09-16", "published": "1979-10-02", "evidence": "SMH, 2 October 1979: the interview weekend coincided with the South Australian election of 15 September"}],
  ["Saulwick", "1982-05-02", {"start": "1982-05-01", "end": "1982-05-02", "published": "1982-05-14", "evidence": "SMH, 14 May 1982: the weekend of May 1 and 2"}],
  ["Saulwick", "1982-08-29", {"start": "1982-08-28", "end": "1982-08-29", "published": "1982-09-11", "evidence": "The Age, 11 September 1982: taken on 28-29 August"}],
  ["Saulwick", "1984-07-29", {"start": "1984-07-21", "end": "1984-07-29", "published": "1984-08-11", "evidence": "The Age, 11 August 1984: interviews held late last month"}],
  ["Saulwick", "1985-03-31", {"start": "1985-03-23", "end": "1985-03-31", "published": "1985-04-06", "evidence": "SMH, 6 April 1985: the last two weekends of March"}],
  ["Saulwick", "1985-07-28", {"start": "1985-07-20", "end": "1985-07-28", "published": "1985-08-06", "evidence": "The Age, 6 August 1985: the last two weekends of July"}],
  ["Saulwick", "1985-09-29", {"start": "1985-09-21", "end": "1985-09-29", "published": "1985-10-07", "sample": 2000, "evidence": "The Age, 7 October 1985: 2,000 people, the last two weekends of September"}],
  ["Saulwick", "1986-03-30", {"start": "1986-03-22", "end": "1986-03-30", "published": "1986-04-07", "evidence": "SMH, 7 April 1986: the last two weekends of March"}],
  ["Saulwick", "1986-11-30", {"start": "1986-11-22", "end": "1986-11-30", "published": "1986-12-06", "sample": 2000, "evidence": "SMH, 6 December 1986, p2: the last two weekends in November, 2,000 voters"}],
  ["Saulwick", "1987-11-05", {"start": "1987-11-04", "end": "1987-11-05", "published": "1987-11-07", "sample": 1017, "evidence": "SMH, 7 November 1987: 1,017 people by telephone on Wednesday and Thursday evenings"}],
  ["Saulwick", "1989-08-30", {"start": "1989-08-28", "end": "1989-08-30", "published": "1989-09-01", "sample": 800, "days": ["1989-08-28", "1989-08-30"], "evidence": "SMH, 1 September 1989, p2, About the poll: August 28 and 30, 800 voters"}],
  ["Saulwick", "1991-03-06", {"start": "1991-03-04", "end": "1991-03-06", "published": "1991-03-08", "evidence": "The Age, 8 March 1991, About the poll: March 1991, from the 4th"}],
  ["Saulwick", "1991-11-23", {"start": "1991-11-22", "end": "1991-11-23", "published": "1991-11-27", "evidence": "The Age, 27 November 1991: 22 and 23 November 1991"}],
  ["Saulwick", "1992-12-02", {"start": "1992-12-01", "end": "1992-12-02", "sample": 1000, "evidence": "SMH, 8 December 1992: December 1 and 2, sample 1,000"}],
  ["Saulwick", "1993-02-27", {"start": "1993-02-26", "end": "1993-02-27", "published": "1993-03-01", "evidence": "SMH, 1 March 1993: taken on Friday and Saturday"}],
  ["McNair Anderson", "1977-11-27", {"end": "1977-11-27", "published": "1977-12-02", "evidence": "SMH, 3 December 1977: the Gallup Poll released yesterday"}],
  ["Saulwick", "1986-04-27", {"start": "1986-04-19", "end": "1986-04-27", "published": "1986-05-05", "sample": 2000, "evidence": "The Age, 5 May 1986: 2,000 people, the last two weekends of April"}],
  ["Saulwick", "1986-07-27", {"start": "1986-07-19", "end": "1986-07-27", "published": "1986-08-02", "sample": 2000, "evidence": "The Age, 2 August 1986, p3: the last two weekends of July, 2,000 voters"}],
  ["Saulwick", "1986-09-28", {"start": "1986-09-20", "end": "1986-09-28", "published": "1986-10-04", "sample": 2000, "evidence": "The Age, 4 October 1986: 2,000 voters, the last two weekends of September"}],
  ["Saulwick", "1986-10-26", {"start": "1986-10-18", "end": "1986-10-26", "published": "1986-11-01", "sample": 2000, "evidence": "The Age, 1 November 1986: 2,000 voters, the last two weekends of October"}],
  ["Saulwick", "1988-05-04", {"start": "1988-05-04", "end": "1988-05-05", "published": "1988-05-06", "sample": 1000, "evidence": "The Age, 6 May 1988, About the poll: 4 and 5 May, 1,000 voters"}],
  ["Spectrum", "1983-02-16", {"end": "1983-02-16", "published": "1983-02-19", "sample": 1871, "evidence": "SMH, 19 February 1983: the Spectrum survey published in today's Weekend Australian"}],
  ["Saulwick", "1974-11-10", {"start": "1974-11-02", "end": "1974-11-03", "published": "1974-11-16", "evidence": "The Age, 16 November 1974: 'conducted two weekends ago', 2,000 people"}],
  ["Saulwick", "1975-12-07", {"start": "1975-12-06", "end": "1975-12-07", "evidence": "SMH, 12 December 1975: 2,000 voters 'last weekend'"}],
  ["Saulwick", "1977-03-06", {"start": "1977-03-05", "end": "1977-03-06", "published": "1977-03-19", "evidence": "The Age, 19 March 1977: the weekend of March 5-6"}],
  ["Saulwick", "1977-06-26", {"start": "1977-06-25", "end": "1977-06-26", "published": "1977-07-09", "evidence": "SMH, 9 July 1977: polling on the weekend of June 25-26"}],
  ["Saulwick", "1980-10-15", {"start": "1980-10-11", "end": "1980-10-12", "published": "1980-10-15", "evidence": "The Age, 15 October 1980: interviewing last weekend, 11-12 October"}],
  ["Saulwick", "1984-11-29", {"start": "1984-11-28", "end": "1984-11-29", "published": "1984-12-01", "evidence": "SMH, 1 December 1984: by telephone on Wednesday and Thursday"}],
  ["ACNielsen", "1998-02-01", {"published": "1998-02-10", "sample": 2059, "evidence": "SMH, 10 February 1998: 2,059 people, January 30 to February 1"}],
  ["Saulwick", "1975-11-30", { start: "1975-11-29", end: "1975-11-30", evidence: "The Age, 9 December 1975: 2,000 people, the weekend of November 29-30" }],
  ["Saulwick", "1980-04-13", { start: "1980-04-12", end: "1980-04-13", published: "1980-04-28", sample: 2000, evidence: "The Age p3 and SMH, 28 April 1980: 2,000 people, the weekend of April 12-13" }],
  ["Saulwick", "1981-05-03", { start: "1981-05-02", end: "1981-05-03", published: "1981-05-20", sample: 2000, evidence: "SMH, 20 May 1981, p11: 2,000 people, the weekend of May 2-3" }],
  ["Saulwick", "1981-08-23", { start: "1981-08-22", end: "1981-08-23", published: "1981-09-09", sample: 2000, evidence: "The Age, 9 September 1981, p18: 2,000 people, the weekend of 22-23 August" }],
  ["Saulwick", "1984-11-11", { start: "1984-11-03", end: "1984-11-11", published: "1984-11-16", sample: 2000, evidence: "SMH, 16 November 1984: 2,000 voters, the first two weekends of November" }],
  ["Saulwick", "1984-11-18", { start: "1984-11-16", end: "1984-11-18", published: "1984-11-23", sample: 2000, evidence: "SMH, 23 November 1984, p6: 2,000 voters, 16-18 November" }],
  ["Saulwick", "1974-12-08", { start: "1974-12-07", end: "1974-12-08", published: "1974-12-16", evidence: "The Age, 16 December 1974: 2,000 people on the weekend of December 7-8" }],
  ["Saulwick", "1981-11-22", { start: "1981-11-21", end: "1981-11-22", published: "1981-12-09", sample: 2000, evidence: "SMH p13 and The Age p4, 9 December 1981: 2,000 people, the weekend of November 21-22" }],
  ["Saulwick", "1984-09-23", { start: "1984-09-14", end: "1984-09-23", published: "1984-10-06", sample: 2000, evidence: "The Age, 6 October 1984: 2,000 people, the weekends of 14-16 and 21-23 September" }],
  ["Saulwick", "1985-08-31", { end: "1985-08-31", published: "1985-09-10", evidence: "The Age, 10 September 1985: the last two weekends of August" }],
  ["Saulwick", "1985-10-27", {"start": "1985-10-19", "end": "1985-10-27", "published": "1985-11-04", "sample": 2000, "evidence": "The Age, 4 November 1985, p3: the last two weekends of October, 2,000 voters"}],
  ["McNair Anderson", "1985-11-10", { start: "1985-11-02", end: "1985-11-10", published: "1985-11-17", evidence: "The Sun-Herald, 17 November 1985: the Gallup Poll, held over the past two weekends" }],
  ["Saulwick", "1986-08-31", { start: "1986-08-23", end: "1986-08-31", published: "1986-09-06", sample: 2000, evidence: "The Age, 6 September 1986: 2,000 voters, the weekends of 23-24 and 30-31 August" }],
  ["Saulwick", "1994-10-26", { start: "1994-10-25", end: "1994-10-26", published: "1994-10-29", evidence: "The Age, 29 October 1994: conducted on Tuesday and Wednesday" }],
  ["Saulwick", "1979-11-18", { start: "1979-11-17", end: "1979-11-18", published: "1979-12-01", sample: 2000, evidence: "The Age, 1 December 1979: 2,000 people, November 17-18" }],
  ["Saulwick", "1985-04-28", { start: "1985-04-20", end: "1985-04-28", published: "1985-05-07", sample: 2027, evidence: "The Age and SMH, 7 May 1985: 2,027 voters, the last two weekends in April" }],
  ["Saulwick", "1985-11-30", { end: "1985-11-30", published: "1985-12-16", sample: 2000, evidence: "SMH, 16 December 1985: some 2,000 people, the last two weekends of November" }],
  ["Saulwick", "1986-02-28", { start: "1986-02-22", end: "1986-03-02", published: "1986-03-10", sample: 2000, evidence: "SMH, 12 March 1986: the last weekend of February and the first weekend of March" }],
  ["McNair Anderson", "1977-12-04", { end: "1977-12-04", published: "1977-12-09", evidence: "SMH, 12 December 1977: the Gallup Poll published in The Sun on Friday" }],
  ["McNair Anderson", "1984-11-25", { end: "1984-11-25", published: "1984-11-28", evidence: "The Age, 29 November 1984: three polls published yesterday, the Melbourne Sun Gallup among them" }],
  ["Saulwick", "1979-04-22", { start: "1979-04-21", end: "1979-04-22", published: "1979-05-11", sample: 2000, evidence: "The Age and SMH, 11 May 1979, page 1: 2,000 people, the weekend of April 21-22" }],
  ["McNair Anderson", "1975-06-15", {"start": "1975-05-31", "end": "1975-06-08", "published": "1975-06-15", "sample": 1910, "evidence": "The Sun-Herald, 15 June 1975, p2: 1,910 electors over the past two weekends, the second 7-8 June"}],
  ["McNair Anderson", "1975-07-15", {"start": "1975-07-05", "end": "1975-07-13", "published": "1975-07-20", "sample": 1985, "evidence": "The Sun-Herald, 20 July 1975, p2: the weekends of 5-6 and 12-13 July, 1,985 people"}],
  ["McNair Anderson", "1975-11-27", {"start": "1975-11-22", "end": "1975-11-23", "published": "1975-11-27", "sample": 1027, "evidence": "SMH, 28 November 1975, p10: published in the Sun yesterday, taken last weekend, 1,027 people"}],
  ["McNair Anderson", "1977-06-12", {"start": "1977-06-04", "end": "1977-06-12", "sample": 2035, "evidence": "SMH, 25 June 1977, p4: the first two weekends of June, 2,035 people"}],
  ["McNair Anderson", "1978-10-15", {"start": "1978-10-07", "end": "1978-10-15", "published": "1978-10-22", "sample": 1983, "evidence": "The Sun-Herald, 22 October 1978, p24: the first two weekends of October, 1,983 people"}],
  ["McNair Anderson", "1979-04-15", {"end": "1979-04-15", "published": "1979-04-21", "evidence": "SMH, 21 April 1979, p2: the Gallup Poll report"}],
  ["McNair Anderson", "1979-08-12", {"start": "1979-08-04", "end": "1979-08-12", "published": "1979-08-18", "sample": 1941, "evidence": "SMH, 18 August 1979, p1: last weekend and the previous weekend, 1,941 people"}],
  ["McNair Anderson", "1979-10-14", {"start": "1979-10-06", "end": "1979-10-14", "published": "1979-10-23", "sample": 1923, "evidence": "SMH, 23 October 1979, p10: the first two weekends of October, 1,923 people"}],
  ["McNair Anderson", "1980-05-11", {"start": "1980-05-03", "end": "1980-05-11", "published": "1980-05-21", "sample": 1933, "evidence": "SMH, 21 May 1980, p3: the first and second weekends of May, 1,933 people"}],
  ["McNair Anderson", "1980-07-13", {"end": "1980-07-13", "published": "1980-07-20", "evidence": "The Sun-Herald, 20 July 1980, p5: the Gallup Poll report"}],
  ["Saulwick", "1985-05-26", {"start": "1985-05-18", "end": "1985-05-26", "published": "1985-06-03", "sample": 2000, "evidence": "The Age, 3 June 1985, p3: the weekends of 18-19 and 25-26 May, about 2,000 voters"}],
  ["Saulwick", "1985-06-30", {"start": "1985-06-22", "end": "1985-06-30", "published": "1985-07-08", "sample": 2000, "evidence": "The Age, 8 July 1985, p3: the weekends of 22-23 and 29-30 June, 2,000 voters"}],
  ["Saulwick", "1975-06-21", {"start": "1975-06-20", "end": "1975-06-21", "published": "1975-07-05", "sample": 2000, "evidence": "The Age, 5 July 1975, p1: conducted on June 20-21, 2,000 voters"}],
  ["Saulwick", "1976-06-15", {"start": "1976-06-26", "end": "1976-06-27", "published": "1976-07-08", "sample": 2000, "evidence": "SMH, 8 July 1976, p2: the weekend of June 26-27, 2,000 people"}],
  ["Saulwick", "1974-07-07", {"start": "1974-07-06", "end": "1974-07-07", "published": "1974-07-20", "sample": 2000, "evidence": "SMH, 20 July 1974, p5: the weekend of July 6-7, 2,000 voters"}],
  ["Saulwick", "1986-06-29", {"start": "1986-06-21", "end": "1986-06-29", "published": "1986-07-05", "sample": 2000, "evidence": "The Age, 5 July 1986, p5: the last two weekends of June, 2,000 voters"}],
  ["AGB McNair", "1993-03-11", {"start": "1993-03-10", "end": "1993-03-11", "evidence": "The Age, 13 March 1993: Wednesday and Thursday"}],
  ["AGB McNair", "1995-01-28", {"start": "1995-01-27", "end": "1995-01-28", "evidence": "The Age, 30 January 1995: Friday and Saturday"}],
  ["AGB McNair", "1995-02-12", {"start": "1995-02-10", "end": "1995-02-12", "evidence": "The Age, 16 March 1995, p4: AgePoll chart, 10-12 February"}],
  ["AGB McNair", "1995-02-25", {"start": "1995-02-24", "end": "1995-02-26", "evidence": "The Age, 16 March 1995, p4: AgePoll chart, 24-26 February"}],
  ["AGB McNair", "1995-03-11", {"start": "1995-03-10", "end": "1995-03-12", "sample": 2084, "evidence": "The Age, 16 March 1995, p4: 10-12 March, 2,084"}],
  ["AGB McNair", "1995-05-06", {"start": "1995-05-05", "end": "1995-05-07", "evidence": "The Age, 18 July 1995, p2: the AgePoll chart dates each wave, 5-7 May"}],
  ["AGB McNair", "1995-05-20", {"start": "1995-05-19", "end": "1995-05-21", "evidence": "The Age, 18 July 1995, p2: the AgePoll chart dates each wave, 19-21 May"}],
  ["AGB McNair", "1995-06-03", {"start": "1995-06-02", "end": "1995-06-04", "evidence": "The Age, 18 July 1995, p2: the AgePoll chart dates each wave, 2-4 June"}],
  ["AGB McNair", "1995-06-17", {"start": "1995-06-16", "end": "1995-06-18", "evidence": "The Age, 18 July 1995, p2: the AgePoll chart dates each wave, 16-18 June"}],
  ["AGB McNair", "1995-07-01", {"start": "1995-06-30", "end": "1995-07-02", "evidence": "The Age, 18 July 1995, p2: the AgePoll chart dates each wave, 30 June-2 July"}],
  ["AGB McNair", "1995-07-15", {"start": "1995-07-14", "end": "1995-07-16", "sample": 2062, "evidence": "The Age, 18 July 1995, p2: 14-16 July, 2,062"}],
  ["AGB McNair", "1995-08-26", {"end": "1995-08-27", "evidence": "SMH, 29 August 1995: conducted last weekend; the chart runs to 27 August"}],
  ["AGB McNair", "1995-09-23", {"start": "1995-09-22", "end": "1995-09-24", "sample": 2056, "evidence": "SMH, 26 September 1995, p2: September 22-24, 2,056"}],
  ["AGB McNair", "1995-10-07", {"start": "1995-10-06", "end": "1995-10-08", "evidence": "The Age, 24 October 1995: AgePoll table, 6-8 October"}],
  ["AGB McNair", "1995-10-21", {"start": "1995-10-20", "end": "1995-10-22", "sample": 2051, "evidence": "The Age, 24 October 1995: the weekend of 20-22 October, 2,051"}],
  ["Quadrant", "1988-11-06", {"start": "1988-11-05", "end": "1988-11-06", "sample": 1247, "evidence": "SMH, 12 November 1988: last weekend, 1,247 in five capital cities"}],
  ["Spectrum", "1984-11-04", {"start": "1984-11-03", "end": "1984-11-04", "published": "1984-11-07", "evidence": "The Age, 8 November 1984: telephone poll last weekend, published in yesterday's Australian"}],
  ["Spectrum", "1983-03-02", {"start": "1983-03-02", "end": "1983-03-02", "evidence": "The Age, 5 March 1983: taken on Wednesday night"}],
  ["Saulwick", "1984-11-25", {"start": "1984-11-24", "end": "1984-11-25", "evidence": "The Age, 30 November 1984: a survey taken last weekend"}],
  ["Saulwick", "1987-06-11", {"start": "1987-06-11", "end": "1987-06-11", "evidence": "The Age, 12 June 1987: by telephone last night"}],
  ["Saulwick", "1987-06-17", {"start": "1987-06-17", "end": "1987-06-17", "evidence": "The Age, 18 June 1987: conducted last night"}],
  ["Saulwick", "1987-06-24", {"start": "1987-06-24", "end": "1987-06-24", "evidence": "The Age, 25 June 1987: conducted last night"}],
  ["Saulwick", "1987-07-08", {"start": "1987-07-08", "end": "1987-07-08", "evidence": "The Age, 9 July 1987: conducted last night"}],
  ["Saulwick", "1987-07-10", {"start": "1987-07-10", "end": "1987-07-10", "evidence": "The Age, 11 July 1987: ended last night"}],
  ["Saulwick", "1990-03-23", {"start": "1990-03-23", "end": "1990-03-23", "evidence": "SMH, 24 March 1990: taken last night"}],
  ["Saulwick", "1990-08-22", {"start": "1990-08-22", "end": "1990-08-22", "evidence": "The Age, 25 August 1990: 22 August"}],
  ["Saulwick", "1991-09-12", {"start": "1991-09-11", "end": "1991-09-12", "evidence": "SMH, 17 September 1991: September 11 and 12"}],
  ["Saulwick", "1992-12-21", {"start": "1992-12-21", "end": "1992-12-21", "evidence": "SMH, 23 December 1992: a snap poll on Monday"}],
  ["Saulwick", "1993-02-10", {"start": "1993-02-10", "end": "1993-02-10", "evidence": "The Age, 12 February 1993: taken on Wednesday"}],
  ["AGB McNair", "1995-11-18", {"start": "1995-11-17", "end": "1995-11-19", "sample": 2062, "evidence": "SMH, 21 November 1995: November 17-19, 2,062"}],
  ["Spectrum", "1983-02-23", {"start": "1983-02-23", "end": "1983-02-23", "published": "1983-02-26", "evidence": "The Age, 28 February 1983: taken last Wednesday night, published in Saturday's Australian"}],
  ["Spectrum", "1984-11-25", {"start": "1984-11-24", "end": "1984-11-25", "evidence": "SMH, 30 November 1984: the polls were all taken last weekend"}]
];
/* a leader-ratings row filed under its publication day, moved to its fieldwork end */
const LEADERS = [
  ["Saulwick", "1992-12-08", { start: "1992-12-01", end: "1992-12-02", published: "1992-12-08", evidence: "SMH, 8 December 1992: December 1 and 2, sample 1,000" }],
];
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const D = read("data/polls.json"), A = read(`${ART}/addresses.json`), WF = read("data/poll-wave-facts.json"), log = [];
const CSVS = ["data/newspapers-leader-ratings.csv", "data/newspapers-preferred-pm.csv"].filter(existsSync);
const csv = Object.fromEntries(CSVS.map((f) => [f, readFileSync(f, "utf8")]));
const FIXES = ".build/historical-poll-src/research/fieldwork-date-corrections.json";
let fixes = readFileSync(FIXES, "utf8");
const find = (map, firm, date) => Object.entries(map).flatMap(([term, rows]) => rows.filter((r) => r.firm === firm && r.date === date).map((r) => ({ term, rows, r })));
const sort = (rows) => rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0));

/* the second weekend of the November 1984 wave rated the leaders on its own: no row held it */
{
  const rows = D.cycleApproval["1983"], date = "1984-11-11", f = "data/newspapers-leader-ratings.csv";
  if (!rows.some((r) => r.firm === "Saulwick" && r.date === date)) {
    rows.push({ date, firm: "Saulwick", pmNet: 58, oppNet: -32, pmPpm: null, oppPpm: null, dateStart: "1984-11-10", published: "1984-11-17" });
    sort(rows);
    log.push(`approval Saulwick ${date}: 58/-32`);
  }
  for (const [who, role, a, d, u, five] of [["bob_hawke", "pm", 66, 8, 26, "very good 27, good 39, fair 26, poor 5, very poor 3"], ["andrew_peacock", "opposition", 15, 47, 38, "very good 3, good 12, fair 38, poor 25, very poor 22"]]) {
    if (csv[f].includes(`\n${date},${who},`)) continue;
    csv[f] += `${date},${who},${role},performance-rating-5pt,${a},${d},${u},all voters,1000,Age Poll (Saulwick),printed,"Rating of performance, 10-11 Nov 1984: ${five}. approve = very good + good, disapprove = poor + very poor, undecided column = fair; not the approve/disapprove question the Morgan and Newspoll rows ask. The Age 17 Nov 1984 p3 (Tim Colebatch, 'Hawke is 4 per cent more popular, says poll'), 'How they rate' table, 1,000 voters",2564092940,https://www.proquest.com/docview/2564092940\n`;
  }
}

/* The Age, 16 November 1992, quotes that week's Bulletin poll on the preferred prime minister too */
{
  const r = D.cycleApproval["1990"].find((a) => a.firm === "AGB McNair" && a.date === "1992-11-04"), f = "data/newspapers-preferred-pm.csv";
  if (r && r.pmPpm == null) { r.pmPpm = 38; r.oppPpm = 31; log.push("AGB McNair 1992-11-04: preferred PM 38/31"); }
  if (!csv[f].includes("\n1992-11-04,paul_keating,")) csv[f] += `1992-11-04,paul_keating,john_hewson,38,31,,AGB McNair,historical midrange wave key,"The Age 16 Nov 1992 p3 (Michelle Grattan, 'Polls show Labor in winning position'), quoting that week's Bulletin poll. Preferred PM pair only; no approval or uncommitted figure inferred.",2521631819,https://www.proquest.com/docview/2521631819\n`;
}

/* preferred prime minister pairs printed with the Bulletin polls of 1994 */
for (const [date, pm, opp, who, id, note] of [["1994-01-05", 35, 31, "john_hewson", "2521553472", "The Age 17 Jan 1994 p3, that week's Bulletin poll"], ["1994-02-16", 37, 26, "john_hewson", "3389757474", "SMH 2 Mar 1994 p2, The Bulletin's February poll"], ["1994-08-17", 39, 36, "alexander_downer", "2527721015", "SMH 29 Aug 1994 p1, the Bulletin poll to be published that week"], ["1994-08-31", 41, 30, "alexander_downer", "2521911277", "The Age 12 Sep 1994 p5, that week's Bulletin poll"]]) {
  const r = D.cycleApproval["1993"].find((a) => a.firm === "AGB McNair" && a.date === date), f = "data/newspapers-preferred-pm.csv";
  if (r && r.pmPpm == null) { r.pmPpm = pm; r.oppPpm = opp; log.push(`AGB McNair ${date}: preferred PM ${pm}/${opp}`); }
  if (!csv[f].includes(`\n${date},paul_keating,`)) csv[f] += `${date},paul_keating,${who},${pm},${opp},,AGB McNair,historical midrange wave key,"${note}. Preferred PM pair only.",${id},https://www.proquest.com/docview/${id}\n`;
}

/* The Age, 24 March 1992, prints the preferred prime minister pair with that week's Bulletin poll */
{
  const r = D.cycleApproval["1990"].find((a) => a.firm === "AGB McNair" && a.date === "1992-03-11"), f = "data/newspapers-preferred-pm.csv";
  if (r && r.pmPpm == null) { r.pmPpm = 36; r.oppPpm = 34; log.push("AGB McNair 1992-03-11: preferred PM 36/34"); }
  if (!csv[f].includes("\n1992-03-11,paul_keating,")) csv[f] += `1992-03-11,paul_keating,john_hewson,36,34,,AGB McNair,historical midrange wave key,"The Age 24 Mar 1992 p3, that week's Bulletin poll. Preferred PM pair only.",2521631315,https://www.proquest.com/docview/2521631315\n`;
}

/* links first, by the date on file */
for (const p of PAGES) {
  const to = `${ART}/${p.dir}/${p.file}`, at = `https://www.proquest.com/docview/${p.id}`, ours = `https://auspoltracker.com/poll-articles/${p.file}`;
  if (!existsSync(to)) { log.push(`file ${p.file}`); if (apply) { mkdirSync(`${ART}/${p.dir}`, { recursive: true }); copyFileSync(`${os.homedir()}/Downloads/${p.saved}`, to); } }
  A[p.file] = at;
  for (const date of p.dates) {
    const moved = FACTS.find((f) => f[0] === p.firm && f[1] === date)?.[2].end;
    let hit = p.ratings ? [] : find(D.cyclePolls, p.firm, date);
    if (!p.ratings && !hit.length && moved) hit = find(D.cyclePolls, p.firm, moved);
    /* a page that only rates the leaders is filed on the ratings row */
    if (!hit.length) hit = find(D.cycleApproval, p.firm, date);
    if (hit.length !== 1) throw new Error(`${p.file}: ${hit.length} rows for ${p.firm} ${date}`);
    const r = hit[0].r;
    if (r.url === at || (r.sources || []).some((s) => s.url === ours)) continue;
    if (!r.url) r.url = at;
    else r.sources = [...(r.sources || []), { label: "Self-hosted article PDF", url: ours, publisher: p.paper }];
    log.push(`link ${p.firm} ${r.date}: ${p.paper}, ${p.on}`);
  }
}
for (const [firm, was, f] of FACTS) {
  let hit = find(D.cyclePolls, firm, was);
  if (!hit.length && f.end) hit = find(D.cyclePolls, firm, f.end);
  if (hit.length !== 1) throw new Error(`${firm} ${was}: ${hit.length} rows`);
  const { term, rows, r } = hit[0], end = f.end || r.date, old = r.date, before = JSON.stringify(r);
  r.date = end;
  if (f.start) { r.dateStart = f.start; delete r.dateApprox; }
  if (f.published) r.published = f.published;
  if (f.sample && r.sample == null) r.sample = f.sample;
  if (f.days) r.fieldDays = f.days;
  sort(rows);
  if (JSON.stringify(r) !== before) log.push(`${firm} ${was}: ${f.start || ""} to ${end}${f.sample ? `, ${f.sample}` : ""}`);
  if (r.sourceId === `historical:${term}:${was}:${firm}`) r.sourceId = `historical:${term}:${end}:${firm}`;
  if (end === old) continue;
  for (const a of Object.values(D.cycleApproval).flat().filter((a) => a.firm === firm && a.date === old)) { a.date = end; delete a.dateApprox; }
  for (const a of Object.values(D.cycleApproval)) sort(a);
  const k = `${term}|${firm}`;
  if (typeof D.cyclePollBases[k] === "string") D.cyclePollBases[k] = D.cyclePollBases[k].replaceAll(`[${old}]`, `[${end}]`);
  for (const w of WF.waves) if (w.house === firm && w.end === old) w.end = end;
  const who = firm === "Saulwick" ? /Saulwick|Age Poll|Herald Survey/ : firm === "Spectrum" ? /Spectrum/ : /McNair/;
  for (const file of CSVS) csv[file] = csv[file].split("\n").map((l) => (l.startsWith(`${old},`) && who.test(l) ? end + l.slice(old.length).replace(",printed-month,", ",printed,") : l)).join("\n");
  const line = JSON.stringify({ house: firm, was: old, start: f.start, end, evidence: f.evidence });
  if (!fixes.includes(line)) fixes = fixes.replace(/\n {2}\]\n\}\s*$/, `,\n    ${line}\n  ]\n}\n`);
}
for (const [firm, was, f] of LEADERS) {
  const hit = find(D.cycleApproval, firm, was);
  if (!hit.length) continue;
  const { rows, r } = hit[0];
  Object.assign(r, { date: f.end, dateStart: f.start, published: f.published });
  delete r.dateApprox;
  sort(rows);
  for (const file of CSVS) csv[file] = csv[file].split("\n").map((l) => (l.startsWith(`${was},`) && /Saulwick|Age Poll|Herald Survey/.test(l) ? f.end + l.slice(was.length).replace(",printed-month,", ",printed,") : l)).join("\n");
  const line = JSON.stringify({ house: firm, was, start: f.start, end: f.end, evidence: f.evidence });
  if (!fixes.includes(line)) fixes = fixes.replace(/\n {2}\]\n\}\s*$/, `,\n    ${line}\n  ]\n}\n`);
  log.push(`${firm} leaders ${was}: to ${f.end}`);
}
console.log(log.join("\n") || "nothing to do");
if (apply) {
  writeAtomic(`${ART}/addresses.json`, JSON.stringify(Object.fromEntries(Object.entries(A).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n");
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  WF.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  writeAtomic("data/poll-wave-facts.json", JSON.stringify(WF, null, 2) + "\n");
  for (const file of CSVS) writeAtomic(file, csv[file]);
  JSON.parse(fixes);
  writeAtomic(FIXES, fixes);
}
