export default function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-400 py-12 border-t border-slate-800">
      <div className="max-w-4xl mx-auto px-4 text-center">
        <img src="/crown.svg" alt="" className="mx-auto mb-5 h-10 w-auto" />
        <h4 className="text-white font-bold uppercase tracking-widest text-sm mb-6">Our Mission</h4>
        <blockquote className="font-serif italic text-xl text-slate-300 mb-8">
          &ldquo;To demonstrate that love by making disciples of all nations for His kingdom and glory.&rdquo;
        </blockquote>
        
        <div className="flex flex-col md:flex-row justify-center gap-8 text-sm mt-12 pt-12 border-t border-slate-800">
          <div>
            <strong className="block text-white mb-1">Visit Us</strong>
            1717 Stafford Avenue<br/>Fredericksburg, VA 22401
          </div>
          <div>
            <strong className="block text-white mb-1">Contact</strong>
            <a href="tel:+15403688050" className="inline-flex items-center justify-center min-h-11 hover:text-white">(540) 368-8050</a>
            <br/>
            <a href="mailto:info@kingdombaptist.com" className="inline-flex items-center justify-center min-h-11 hover:text-white">info@kingdombaptist.com</a>
          </div>
        </div>
        
        <div className="mt-12 text-xs text-slate-400">
          © {new Date().getFullYear()} Kingdom Baptist Church. Built with ❤️.
        </div>
      </div>
    </footer>
  );
}