import { describe, expect, it } from "vitest";
import { createContainer } from "./container";

type Sample = { greet: () => string; shout: () => string };

const real = (): Sample => ({ greet: () => "hello", shout: () => "HELLO" });
const fake = (): Sample => ({ greet: () => "fake hello", shout: () => "FAKE HELLO" });

describe("dependency container", () => {
  it("gives the real implementations by default", () => {
    const container = createContainer({ real, fake }, {});
    expect(container.get().greet()).toBe("hello");
  });

  it("gives the fakes in fakes mode", () => {
    const container = createContainer({ real, fake }, { BAKERY_FAKES: "1" });
    expect(container.get().greet()).toBe("fake hello");
  });

  it("never uses fakes in Vercel production", () => {
    const container = createContainer({ real, fake }, { BAKERY_FAKES: "1", VERCEL_ENV: "production" });
    expect(container.get().greet()).toBe("hello");
  });

  it("lets a test override single entries and then reset", () => {
    const container = createContainer({ real, fake }, {});
    container.override({ greet: () => "overridden" });
    expect(container.get().greet()).toBe("overridden");
    expect(container.get().shout()).toBe("HELLO");
    container.reset();
    expect(container.get().greet()).toBe("hello");
  });

  it("builds the services once, on the first call", () => {
    let builds = 0;
    const container = createContainer(
      {
        real: () => {
          builds += 1;
          return real();
        },
        fake,
      },
      {},
    );
    container.get();
    container.get();
    expect(builds).toBe(1);
  });
});
