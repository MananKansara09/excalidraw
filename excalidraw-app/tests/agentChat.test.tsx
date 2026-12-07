import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { vi } from "vitest";

import { AGENTS } from "../components/ClaudePanel/agents";
import { ClaudePanel } from "../components/ClaudePanel/ClaudePanel";

vi.mock("../components/ClaudePanel/claudeBridge", () => ({
  getStatus: async () => ({
    state: "ok",
    loggedIn: true,
    email: "a@example.com",
  }),
  getModels: async () => [],
  streamChat: async (
    _base: string,
    _body: unknown,
    handlers: { onText: (text: string) => void },
  ) => handlers.onText("Done drawing"),
}));

const element = { id: "a", type: "rectangle", version: 1, isDeleted: false };

const createAPI = () => {
  let elements: any[] = [element];
  return {
    getSceneElementsIncludingDeleted: () => elements,
    getSceneElements: () => elements.filter((el) => !el.isDeleted),
    getAppState: () => ({ selectedElementIds: {} }),
    getFiles: () => ({}),
    addFiles: vi.fn(),
    setViewport: vi.fn(),
    updateScene: vi.fn((scene: { elements: any[] }) => {
      elements = scene.elements;
    }),
  };
};

const renderPanel = (sceneKey: string, api = createAPI()) =>
  render(
    <ClaudePanel
      agent={AGENTS[0]}
      sceneKey={sceneKey}
      active
      layout={{ open: true, wide: false, mode: "panel" }}
      onLayout={() => {}}
      onBusyChange={() => {}}
      excalidrawAPI={api as any}
      theme="light"
    />,
  );

const send = async (text: string) => {
  await screen.findByText("What shall we draw?");
  fireEvent.change(screen.getByLabelText("Message Claude"), {
    target: { value: text },
  });
  await act(async () => {
    fireEvent.click(screen.getByLabelText("Send"));
  });
};

describe("agent chat", () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollTo = () => {};
  });

  it("lists only the open scene's chats and restores a prompt's canvas", async () => {
    const api = createAPI();
    renderPanel("cloud:one", api);
    await send("draw on scene one");
    // leaving right away must still save the chat
    cleanup();

    renderPanel("cloud:two");
    await screen.findByText("What shall we draw?");
    fireEvent.click(screen.getByRole("tab", { name: "History" }));
    expect(screen.queryByText("draw on scene one")).toBeNull();
    cleanup();

    // reopened later, the canvas having changed since
    api.updateScene({
      elements: [element, { ...element, id: "b" }],
    });
    renderPanel("cloud:one", api);
    await screen.findByText("What shall we draw?");
    fireEvent.click(screen.getByRole("tab", { name: "History" }));
    fireEvent.click(await screen.findByText("draw on scene one"));
    fireEvent.click(screen.getByText("Restore checkpoint"));

    await waitFor(() =>
      expect(api.getSceneElements().map((el) => el.id)).toEqual(["a"]),
    );
  });
});
