# Laws

Laws define ThoughtB's required product and user experience behavior. They are the source of truth for what the product does, independent of how the current implementation is structured.

The key words **MUST** and **MUST NOT** in this directory are to be interpreted as described in [BCP 14](https://www.rfc-editor.org/info/bcp14) ([RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174)) when, and only when, they appear in all capitals.

> The structure of this directory (laws as short, testable product invariants that outrank code) is adapted from the [Berd](https://github.com/block/berd) project, Apache License 2.0. The laws themselves are ThoughtB's own.

## Rules for laws

- A law MUST describe behavior that is observable in the product.
- A law MUST specify product or user experience behavior, not implementation details.
- A law MUST express a deliberately settled, durable invariant that should survive feature redesigns.
- A law MUST state one requirement and be understandable on its own.
- A law MUST use **MUST** or **MUST NOT**.
- Feature requirements, field lists, formats, pricing and other changeable policy MUST NOT be written as laws.
- Product decisions that are not settled MUST NOT be written as laws.
- Code and tests MUST conform to the laws. When they disagree, change the code and tests, or propose a product-approved change to the law.

## Working with laws

Before planning, implementing or reviewing a behavior change, read this file and every law file relevant to the area. A pull request that changes observable behavior MUST name the affected laws and MUST update the code, tests or laws so they agree.

## Files

- [TRUST.md](TRUST.md): how AI-derived meaning is presented and corrected
- [PRIVACY.md](PRIVACY.md): ownership, isolation and sharing of entries
- [ACCESS.md](ACCESS.md): who can use what, and when
