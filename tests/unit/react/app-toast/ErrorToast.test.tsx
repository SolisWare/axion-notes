/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import ErrorToast from "../../../../src/components/ErrorToast";

describe("ErrorToast", () => {
  it("announces the supplied error without requiring an action", () => {
    render(<ErrorToast message="Unable to open the file." />);

    expect(screen.getByRole("alert")).toHaveTextContent("Unable to open the file.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("runs the configured action and leaves dismissal to the caller", () => {
    const onClick = vi.fn();
    render(<ErrorToast message="Upload failed." action={{ label: "Choose another file", onClick }} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose another file" }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByRole("alert")).toBeVisible();
  });
});
