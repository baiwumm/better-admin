package cc.betteradmin.common;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class EmailsTest {

	@Test
	void rejectsSingleLabelDomainAndMalformedAddresses() {
		assertFalse(Emails.isValid("a@b"));
		assertFalse(Emails.isValid("user@localhost"));
		assertFalse(Emails.isValid("a@b.c"));
		assertFalse(Emails.isValid("bad@-x.com"));
		assertFalse(Emails.isValid("bad@x..com"));
		assertFalse(Emails.isValid("a b@example.com"));
		assertFalse(Emails.isValid("no-at-sign.example.com"));
		assertFalse(Emails.isValid(null));
	}

	@Test
	void acceptsCommonValidAddresses() {
		assertTrue(Emails.isValid("admin@better-admin.cc"));
		assertTrue(Emails.isValid("contract_demo_other@contract.test"));
		assertTrue(Emails.isValid("a.b+tag@sub.example.co"));
	}
}
