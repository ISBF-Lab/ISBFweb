# frozen_string_literal: true

RSpec.describe OIDCFaradayFormatter do
  it "only logs the HTTP method and status of a token exchange" do
    output = StringIO.new
    logger = Logger.new(output)
    logger.formatter = ->(_severity, _time, _name, message) { "#{message}\n" }
    connection =
      Faraday.new do |builder|
        builder.response :logger, logger, formatter: described_class
        builder.adapter :test do |stub|
          stub.post("/token") do
            [200, { "Set-Cookie" => "private=test" }, '{"access_token":"test"}']
          end
        end
      end

    connection.post("/token?code=test", "client_secret=test", "Authorization" => "Basic test")
    expect(output.string.lines(chomp: true)).to eq(
      ["OIDC Debugging: request POST", "OIDC Debugging: response to POST, status 200"],
    )
  end
end
