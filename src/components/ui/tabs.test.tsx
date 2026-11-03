import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { Input } from "./input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

it("retains mounted panel state while hiding inactive controls from focus and accessibility", async () => {
  const user = userEvent.setup();
  render(<Tabs defaultValue="one">
    <TabsList><TabsTrigger value="one">One</TabsTrigger><TabsTrigger value="two">Two</TabsTrigger></TabsList>
    <TabsContent value="one" forceMount><Input aria-label="Draft" defaultValue="" /></TabsContent>
    <TabsContent value="two" forceMount><Input aria-label="Other draft" defaultValue="" /></TabsContent>
  </Tabs>);
  const input = screen.getByRole("textbox", { name: "Draft" });
  await user.type(input, "Keep this");
  expect(screen.queryByRole("textbox", { name: "Other draft" })).toBeNull();
  await user.click(screen.getByRole("tab", { name: "Two" }));
  expect(screen.queryByRole("textbox", { name: "Draft" })).toBeNull();
  expect(input.isConnected).toBe(true);
  expect(input.closest('[role="tabpanel"]')?.hasAttribute("inert")).toBe(true);
  await user.click(screen.getByRole("tab", { name: "One" }));
  expect(screen.getByRole("textbox", { name: "Draft" })).toBe(input);
  expect(input).toHaveProperty("value", "Keep this");
});
