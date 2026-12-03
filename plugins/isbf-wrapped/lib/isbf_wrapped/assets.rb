# frozen_string_literal: true

module ::IsbfWrapped
  module Assets
    ROOT = Pathname.new(File.expand_path("../../web", __dir__))
    STATIC_PATH = %r{\Astatic/[a-zA-Z0-9][a-zA-Z0-9_.-]*-[a-zA-Z0-9_-]{8,}\.[a-z0-9]+\z}
    CONTENT_TYPES = {
      ".avif" => "image/avif",
      ".css" => "text/css; charset=utf-8",
      ".gif" => "image/gif",
      ".html" => "text/html; charset=utf-8",
      ".ico" => "image/x-icon",
      ".jpeg" => "image/jpeg",
      ".jpg" => "image/jpeg",
      ".js" => "text/javascript; charset=utf-8",
      ".mjs" => "text/javascript; charset=utf-8",
      ".png" => "image/png",
      ".svg" => "image/svg+xml",
      ".webp" => "image/webp",
      ".woff2" => "font/woff2",
    }.freeze

    def self.find(path)
      index = path == "index.html"
      return if !index && !STATIC_PATH.match?(path)

      type = CONTENT_TYPES[File.extname(path)]
      return if !type || (!index && File.extname(path) == ".html")

      root = ROOT.realpath
      manifest = root.join("asset-manifest.json")
      return if manifest.realpath != manifest

      entries = JSON.parse(manifest.read)
      return unless entries.is_a?(Hash)

      entry = entries[path]
      return unless entry.is_a?(Hash) && entry["file"] == "dist/#{path}"
      return unless /\A[0-9a-f]{64}\z/.match?(entry["sha256"].to_s)

      file = root.join(entry.fetch("file"))
      return unless file.realpath == file && file.file?

      { file: file.to_s, type: }
    rescue SystemCallError, JSON::ParserError, TypeError
      nil
    end
  end
end
