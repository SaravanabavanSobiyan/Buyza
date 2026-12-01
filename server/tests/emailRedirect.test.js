import { startDb, stopDb } from "./helpers.js";
import EmailJob from "../src/models/EmailJob.js";
import { __setTransport, enqueueEmail, processDueJobs } from "../src/services/email.service.js";

const emailData = {
  orderNumber: "ORD-2026-000001",
  isGuest: true,
  items: [{ name: "Tee", quantity: 1, lineTotal: 1000 }],
  subtotal: 1000,
  discount: 0,
  shipping: 350,
  total: 1350,
  shippingName: "Standard",
  address: {
    fullName: "Nimal Perera",
    phone: "0771234567",
    line1: "1 Road",
    city: "Colombo",
    province: "Western",
    postalCode: "00300",
  },
  paymentMethod: "cod",
};

let originalRedirect;
beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  originalRedirect = process.env.EMAIL_REDIRECT_TO;
  await EmailJob.deleteMany();
  __setTransport(null);
});
afterEach(() => {
  if (originalRedirect === undefined) delete process.env.EMAIL_REDIRECT_TO;
  else process.env.EMAIL_REDIRECT_TO = originalRedirect;
  __setTransport(null);
});

test("staging redirects email and prevents replies reaching the real recipient", async () => {
  const sent = [];
  __setTransport({ sendMail: async (message) => (sent.push(message), { messageId: "test-message" }) });
  process.env.EMAIL_REDIRECT_TO = "qa@shop.example";
  await enqueueEmail({
    to: "customer@real.example",
    replyTo: "reply@real.example",
    template: "orderConfirmation",
    data: emailData,
  });
  await processDueJobs();

  expect(sent).toHaveLength(1);
  expect(sent[0].to).toBe("qa@shop.example");
  expect(sent[0].subject).toMatch(/^\[to: customer@real\.example\]/);
  expect(sent[0].replyTo).toBeUndefined();
  expect(JSON.stringify(sent[0])).not.toContain("reply@real.example");
});
