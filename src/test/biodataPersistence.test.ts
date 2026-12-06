import { describe, it, expect } from "vitest";
import {
  buildPreFilledPpdbData,
  diffStudentBiodata,
  mergeChangeHistory,
} from "@/lib/biodataHistory";

describe("PPDB & Biodata Persistence", () => {
  it("records change history with old value, new value, and timestamp", () => {
    const prev = {
      full_name: "Faiza Humaira",
      nickname: "Aira",
      gender: "P",
      birth_place: "Jakarta",
      birth_date: "2019-09-19",
      address: "Jl. Melati No. 1",
    };

    const next = {
      ...prev,
      nickname: "Faiza",
      address: "Jl. Mawar No. 10",
    };

    const timestamp = "2026-12-06T08:30:00.000Z";
    const changes = diffStudentBiodata(prev, next, timestamp);

    expect(changes).toHaveLength(2);
    expect(changes[0]).toEqual({
      field: "nickname",
      label: "Nama Panggilan",
      oldValue: "Aira",
      newValue: "Faiza",
      changedAt: timestamp,
    });
    expect(changes[1]).toEqual({
      field: "address",
      label: "Alamat",
      oldValue: "Jl. Melati No. 1",
      newValue: "Jl. Mawar No. 10",
      changedAt: timestamp,
    });

    const merged = mergeChangeHistory([], changes);
    expect(merged).toHaveLength(2);
  });

  it("pre-fills Daftar Ulang ke TK B without losing existing student data", () => {
    const student = {
      id: "stu-1",
      full_name: "Faiza Humaira",
      nickname: "Aira",
      gender: "P",
      birth_place: "Jakarta",
      birth_date: "2019-09-19",
      address: "Jl. Melati No. 1",
      metadata: {
        nikAnak: "3171000000000001",
        namaAyah: "Muhamad Ikhsan",
      },
    };

    const prefilled = buildPreFilledPpdbData(student, "TK B");
    expect(prefilled.namaLengkap).toBe("Faiza Humaira");
    expect(prefilled.namaPanggilan).toBe("Aira");
    expect(prefilled.kelasTujuan).toBe("TK B");
    expect(prefilled.isDaftarUlang).toBe(true);
    expect(prefilled.previousStudentId).toBe("stu-1");
    expect(prefilled.nikAnak).toBe("3171000000000001");
    expect(prefilled.namaAyah).toBe("Muhamad Ikhsan");
  });

  it("persists edited biodata across simulated save and page reload", () => {
    // Simulate initial DB record
    let dbStudent = {
      id: "stu-1",
      full_name: "Faiza Humaira",
      nickname: "Aira",
      gender: "P",
      birth_place: "Jakarta",
      birth_date: "2019-09-19",
      address: "Jl. Melati No. 1",
      photo_url: null as string | null,
      metadata: { namaPanggilan: "Aira", alamat: "Jl. Melati No. 1" } as Record<string, unknown>,
    };

    // Simulate parent editing and saving
    const edited = {
      full_name: "Faiza Humaira Assadiyah",
      nickname: "Aira",
      gender: "P",
      birth_place: "Depok",
      birth_date: "2019-09-19",
      address: "Jl. Kenanga No. 5",
    };

    const changes = diffStudentBiodata(dbStudent, edited, "2026-12-06T08:35:00.000Z");
    const nextHistory = mergeChangeHistory(dbStudent.metadata.change_history, changes);

    dbStudent = {
      ...dbStudent,
      ...edited,
      metadata: {
        ...dbStudent.metadata,
        namaPanggilan: edited.nickname,
        alamat: edited.address,
        change_history: nextHistory,
      },
    };

    // Simulate page reload reading back from DB
    const reloadedForm = {
      full_name: dbStudent.full_name || "",
      nickname: dbStudent.nickname || String(dbStudent.metadata.namaPanggilan || ""),
      gender: dbStudent.gender || "L",
      birth_place: dbStudent.birth_place || "",
      birth_date: dbStudent.birth_date || "",
      address: dbStudent.address || String(dbStudent.metadata.alamat || ""),
    };

    expect(reloadedForm.full_name).toBe("Faiza Humaira Assadiyah");
    expect(reloadedForm.birth_place).toBe("Depok");
    expect(reloadedForm.address).toBe("Jl. Kenanga No. 5");
    expect(Array.isArray(dbStudent.metadata.change_history)).toBe(true);
    expect((dbStudent.metadata.change_history as unknown[]).length).toBe(3);
  });
});
