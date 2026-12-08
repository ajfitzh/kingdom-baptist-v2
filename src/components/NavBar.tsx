"use client";

import { useState } from 'react';
import Link from 'next/link';

const links = [
  { href: "/about", label: "About Us" },
  { href: "/media", label: "Sermons" },
  { href: "/ministries", label: "Ministries" },
  { href: "/give", label: "Giving" },
];

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5 min-h-11 font-bold text-xl tracking-tight text-blue-900" onClick={() => setIsOpen(false)}>
          <img src="/crown.svg" alt="" className="h-8 w-auto" />
          Kingdom Baptist
        </Link>

        <div className="hidden md:flex items-center gap-1 text-sm font-medium text-slate-600">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="inline-flex items-center min-h-11 px-2.5 hover:text-blue-900 transition-colors">
              {link.label}
            </Link>
          ))}
          <Link href="/connect" className="inline-flex items-center min-h-11 px-3 ml-1 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700">
            Plan a Visit
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          aria-label={isOpen ? "Close menu" : "Open menu"}
          className="md:hidden inline-flex items-center justify-center min-h-11 min-w-11 text-slate-700 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <span className="text-2xl font-bold leading-none" aria-hidden="true">{isOpen ? "✕" : "≡"}</span>
        </button>
      </div>

      {isOpen && (
        <div className="md:hidden bg-white border-t border-slate-100 absolute w-full left-0 shadow-xl">
          <div className="flex flex-col p-3">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="flex items-center justify-center min-h-11 text-slate-700 font-medium hover:bg-slate-50 rounded-lg"
                onClick={() => setIsOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/connect"
              className="flex items-center justify-center min-h-11 bg-blue-600 text-white font-bold rounded-lg mt-2"
              onClick={() => setIsOpen(false)}
            >
              Plan a Visit
            </Link>
          </div>
        </div>
      )}
    </nav>
  );
}
