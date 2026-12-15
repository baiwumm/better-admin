package cc.betteradmin.common;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

class ClientIpResolverTest {

	private static MockHttpServletRequest request(String xff) {
		MockHttpServletRequest request = new MockHttpServletRequest();
		request.setRemoteAddr("127.0.0.1");
		if (xff != null) {
			request.addHeader("X-Forwarded-For", xff);
		}
		return request;
	}

	@Test
	void matchesExpressTrustProxyThreeSemantics() {
		assertEquals("127.0.0.1", ClientIpResolver.trustedIp(request(null)));
		assertEquals("1.1.1.1", ClientIpResolver.trustedIp(request("1.1.1.1")));
		assertEquals("1.1.1.1", ClientIpResolver.trustedIp(request("1.1.1.1, 2.2.2.2")));
		assertEquals("1.1.1.1", ClientIpResolver.trustedIp(request("1.1.1.1, 2.2.2.2, 3.3.3.3")));
		assertEquals("2.2.2.2", ClientIpResolver.trustedIp(request("1.1.1.1, 2.2.2.2, 3.3.3.3, 4.4.4.4")));
	}

	@Test
	void leftmostIpTakesFirstForwardedEntry() {
		assertEquals("1.1.1.1", ClientIpResolver.leftmostForwardedIp(request("1.1.1.1, 2.2.2.2")));
		assertEquals("127.0.0.1", ClientIpResolver.leftmostForwardedIp(request(null)));
	}
}
