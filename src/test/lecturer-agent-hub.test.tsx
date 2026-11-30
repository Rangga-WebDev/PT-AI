/** @format */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LecturerAgentLauncher } from "@/features/agents/components/lecturer-agent-launcher";
import { lecturerAgentLinks } from "@/lib/agents/catalog";

vi.mock("next/link",()=>({default:({href,children,...props}: React.ComponentProps<"a">)=><a href={href} {...props}>{children}</a>}));
afterEach(cleanup);
const classes=[{id:"first",name:"Kelas A",courseName:"PKN"},{id:"second",name:"Kelas B",courseName:"Pancasila"}];

describe("pusat agen dosen",()=>{
  it("seluruh alat tetap terlihat tanpa Gemini",()=>{
    render(<LecturerAgentLauncher classes={classes} mode="unconfigured"/>);
    expect(screen.getByRole("status")).toHaveTextContent("Gemini belum dikonfigurasi");
    expect(screen.getByRole("link",{name:"Buka Buat tugas & soal"})).toHaveAttribute("href","/app/lecturer/classes/first/exams#buat-sesi");
    expect(screen.getByRole("link",{name:"Buka Video materi Gustaf"})).toHaveAttribute("href","/app/lecturer/classes/first/agents#video");
    expect(screen.getByRole("link",{name:"Buka Proses nilai otomatis"})).toBeInTheDocument();
  });
  it("pilihan kelas mengubah seluruh tautan berbasis kelas",()=>{
    render(<LecturerAgentLauncher classes={classes} mode="external"/>);
    fireEvent.change(screen.getByLabelText("Kelas untuk agen"),{target:{value:"second"}});
    expect(screen.getByRole("link",{name:"Buka Rekap nilai"})).toHaveAttribute("href","/app/lecturer/classes/second/grades");
    expect(screen.getByRole("link",{name:"Buka Pendamping belajar"})).toHaveAttribute("href","/app/lecturer/classes/second/agents#coach");
    expect(screen.getByRole("status")).toHaveTextContent("belum diuji");
  });
  it("tetap memberi jalan ketika dosen belum memiliki kelas",()=>{
    render(<LecturerAgentLauncher classes={[]} mode="simulation"/>);
    expect(screen.queryByLabelText("Kelas untuk agen")).not.toBeInTheDocument();
    expect(screen.getByRole("link",{name:"Buka Penyekoran Instrumen 1"})).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("mode simulasi");
  });
  it("tidak mengarahkan dosen ke halaman khusus mahasiswa",()=>{
    for(const item of lecturerAgentLinks("class")){
      expect(item.href).toMatch(/^\/app\/lecturer\//);
      if(item.secondary)expect(item.secondary.href).toMatch(/^\/app\/lecturer\//);
    }
  });
});