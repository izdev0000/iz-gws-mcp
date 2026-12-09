import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { google } from "googleapis";
import { z } from "zod";
import { getAuthClient } from "./auth.js";

const auth = getAuthClient();
const slides = google.slides({ version: "v1", auth });
const docs = google.docs({ version: "v1", auth });
const sheets = google.sheets({ version: "v4", auth });
const drive = google.drive({ version: "v3", auth });

const server = new McpServer({
  name: "google-workspace",
  version: "2.0.0",
});

// Create a new presentation
server.tool(
  "create_presentation",
  "Create a new Google Slides presentation",
  {
    title: z.string().describe("Title of the presentation"),
  },
  async ({ title }) => {
    const res = await slides.presentations.create({
      requestBody: { title },
    });
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            {
              presentationId: res.data.presentationId,
              title: res.data.title,
              url: `https://docs.google.com/presentation/d/${res.data.presentationId}/edit`,
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// Add a slide
server.tool(
  "add_slide",
  "Add a new slide to a presentation",
  {
    presentationId: z.string().describe("The presentation ID"),
    layout: z
      .enum(["BLANK", "TITLE", "TITLE_AND_BODY", "TITLE_AND_TWO_COLUMNS", "TITLE_ONLY", "SECTION_HEADER"])
      .default("BLANK")
      .describe("Slide layout"),
  },
  async ({ presentationId, layout }) => {
    const layoutMap: Record<string, string> = {
      BLANK: "BLANK",
      TITLE: "TITLE",
      TITLE_AND_BODY: "TITLE_AND_BODY",
      TITLE_AND_TWO_COLUMNS: "TITLE_AND_TWO_COLUMNS",
      TITLE_ONLY: "TITLE_ONLY",
      SECTION_HEADER: "SECTION_HEADER",
    };
    const res = await slides.presentations.batchUpdate({
      presentationId,
      requestBody: {
        requests: [
          {
            createSlide: {
              slideLayoutReference: {
                predefinedLayout: layoutMap[layout],
              },
            },
          },
        ],
      },
    });
    const slideId = res.data.replies?.[0]?.createSlide?.objectId;
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({ slideId, message: "Slide added successfully" }, null, 2),
        },
      ],
    };
  }
);

// Add text to a slide element
server.tool(
  "add_text",
  "Add text to a specific element on a slide. Use get_presentation to find element IDs first.",
  {
    presentationId: z.string().describe("The presentation ID"),
    objectId: z.string().describe("The ID of the shape/text box to insert text into"),
    text: z.string().describe("The text to insert"),
  },
  async ({ presentationId, objectId, text }) => {
    await slides.presentations.batchUpdate({
      presentationId,
      requestBody: {
        requests: [
          {
            insertText: {
              objectId,
              text,
              insertionIndex: 0,
            },
          },
        ],
      },
    });
    return {
      content: [
        {
          type: "text" as const,
          text: `Text added to element ${objectId}`,
        },
      ],
    };
  }
);

// Create a text box on a slide
server.tool(
  "create_textbox",
  "Create a new text box on a slide with specified position and size",
  {
    presentationId: z.string().describe("The presentation ID"),
    slideId: z.string().describe("The slide object ID (page ID)"),
    text: z.string().describe("Text content for the text box"),
    x: z.number().default(100).describe("X position in points from left"),
    y: z.number().default(100).describe("Y position in points from top"),
    width: z.number().default(400).describe("Width in points"),
    height: z.number().default(100).describe("Height in points"),
  },
  async ({ presentationId, slideId, text, x, y, width, height }) => {
    const elementId = `textbox_${Date.now()}`;
    await slides.presentations.batchUpdate({
      presentationId,
      requestBody: {
        requests: [
          {
            createShape: {
              objectId: elementId,
              shapeType: "TEXT_BOX",
              elementProperties: {
                pageObjectId: slideId,
                size: {
                  width: { magnitude: width, unit: "PT" },
                  height: { magnitude: height, unit: "PT" },
                },
                transform: {
                  scaleX: 1,
                  scaleY: 1,
                  translateX: x,
                  translateY: y,
                  unit: "PT",
                },
              },
            },
          },
          {
            insertText: {
              objectId: elementId,
              text,
              insertionIndex: 0,
            },
          },
        ],
      },
    });
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({ elementId, message: "Text box created successfully" }, null, 2),
        },
      ],
    };
  }
);

// Get presentation details
server.tool(
  "get_presentation",
  "Get details of a presentation including all slides and their elements",
  {
    presentationId: z.string().describe("The presentation ID"),
  },
  async ({ presentationId }) => {
    const res = await slides.presentations.get({ presentationId });
    const summary = {
      title: res.data.title,
      slideCount: res.data.slides?.length ?? 0,
      slides: res.data.slides?.map((slide, i) => ({
        index: i,
        objectId: slide.objectId,
        elements: slide.pageElements?.map((el) => ({
          objectId: el.objectId,
          type: el.shape?.shapeType ?? el.image ? "IMAGE" : "UNKNOWN",
          hasText: !!el.shape?.text,
          textContent: el.shape?.text?.textElements
            ?.filter((te) => te.textRun)
            .map((te) => te.textRun?.content)
            .join(""),
        })),
      })),
    };
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(summary, null, 2),
        },
      ],
    };
  }
);

// Batch update - for advanced operations
server.tool(
  "batch_update",
  "Execute batch update requests on a presentation. Supports all Google Slides API request types.",
  {
    presentationId: z.string().describe("The presentation ID"),
    requests: z
      .string()
      .describe("JSON string of an array of Google Slides API request objects"),
  },
  async ({ presentationId, requests }) => {
    const parsed = JSON.parse(requests);
    const res = await slides.presentations.batchUpdate({
      presentationId,
      requestBody: { requests: parsed },
    });
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(res.data, null, 2),
        },
      ],
    };
  }
);

// =====================
// Google Docs Tools
// =====================

// Create a new document
server.tool(
  "docs_create",
  "Create a new Google Docs document",
  {
    title: z.string().describe("Title of the document"),
  },
  async ({ title }) => {
    const res = await docs.documents.create({ requestBody: { title } });
    return {
      content: [{
        type: "text" as const,
        text: JSON.stringify({
          documentId: res.data.documentId,
          title: res.data.title,
          url: `https://docs.google.com/document/d/${res.data.documentId}/edit`,
        }, null, 2),
      }],
    };
  }
);

// Get document content
server.tool(
  "docs_get",
  "Get the content of a Google Docs document",
  {
    documentId: z.string().describe("The document ID"),
  },
  async ({ documentId }) => {
    const res = await docs.documents.get({ documentId });
    const content = res.data.body?.content?.map((el) => {
      if (el.paragraph) {
        return el.paragraph.elements
          ?.map((e) => e.textRun?.content ?? "")
          .join("");
      }
      if (el.table) {
        return "[TABLE]";
      }
      return "";
    }).join("") ?? "";
    return {
      content: [{
        type: "text" as const,
        text: JSON.stringify({ title: res.data.title, content }, null, 2),
      }],
    };
  }
);

// Insert text into a document
server.tool(
  "docs_insert_text",
  "Insert text at a specific position in a Google Docs document",
  {
    documentId: z.string().describe("The document ID"),
    text: z.string().describe("Text to insert"),
    index: z.number().default(1).describe("Position index (1 = beginning of document)"),
  },
  async ({ documentId, text, index }) => {
    await docs.documents.batchUpdate({
      documentId,
      requestBody: {
        requests: [{ insertText: { text, location: { index } } }],
      },
    });
    return {
      content: [{ type: "text" as const, text: "Text inserted successfully" }],
    };
  }
);

// Batch update a document
server.tool(
  "docs_batch_update",
  "Execute batch update requests on a Google Docs document. Supports all Docs API request types.",
  {
    documentId: z.string().describe("The document ID"),
    requests: z.string().describe("JSON string of an array of Google Docs API request objects"),
  },
  async ({ documentId, requests }) => {
    const parsed = JSON.parse(requests);
    const res = await docs.documents.batchUpdate({
      documentId,
      requestBody: { requests: parsed },
    });
    return {
      content: [{ type: "text" as const, text: JSON.stringify(res.data, null, 2) }],
    };
  }
);

// =====================
// Google Sheets Tools
// =====================

// Create a new spreadsheet
server.tool(
  "sheets_create",
  "Create a new Google Sheets spreadsheet",
  {
    title: z.string().describe("Title of the spreadsheet"),
  },
  async ({ title }) => {
    const res = await sheets.spreadsheets.create({
      requestBody: { properties: { title } },
    });
    return {
      content: [{
        type: "text" as const,
        text: JSON.stringify({
          spreadsheetId: res.data.spreadsheetId,
          title: res.data.properties?.title,
          url: `https://docs.google.com/spreadsheets/d/${res.data.spreadsheetId}/edit`,
        }, null, 2),
      }],
    };
  }
);

// Read values from a spreadsheet
server.tool(
  "sheets_read",
  "Read values from a range in a Google Sheets spreadsheet",
  {
    spreadsheetId: z.string().describe("The spreadsheet ID"),
    range: z.string().describe("The A1 notation range to read (e.g. 'Sheet1!A1:D10')"),
  },
  async ({ spreadsheetId, range }) => {
    const res = await sheets.spreadsheets.values.get({ spreadsheetId, range });
    return {
      content: [{
        type: "text" as const,
        text: JSON.stringify({ range: res.data.range, values: res.data.values }, null, 2),
      }],
    };
  }
);

// Write values to a spreadsheet
server.tool(
  "sheets_write",
  "Write values to a range in a Google Sheets spreadsheet",
  {
    spreadsheetId: z.string().describe("The spreadsheet ID"),
    range: z.string().describe("The A1 notation range to write (e.g. 'Sheet1!A1')"),
    values: z.string().describe("JSON string of 2D array of values (e.g. '[[\"Name\",\"Age\"],[\"Alice\",30]]')"),
  },
  async ({ spreadsheetId, range, values }) => {
    const parsed = JSON.parse(values);
    const res = await sheets.spreadsheets.values.update({
      spreadsheetId,
      range,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: parsed },
    });
    return {
      content: [{
        type: "text" as const,
        text: JSON.stringify({
          updatedRange: res.data.updatedRange,
          updatedRows: res.data.updatedRows,
          updatedColumns: res.data.updatedColumns,
          updatedCells: res.data.updatedCells,
        }, null, 2),
      }],
    };
  }
);

// Append values to a spreadsheet
server.tool(
  "sheets_append",
  "Append rows to a Google Sheets spreadsheet",
  {
    spreadsheetId: z.string().describe("The spreadsheet ID"),
    range: z.string().describe("The A1 notation range (e.g. 'Sheet1!A1')"),
    values: z.string().describe("JSON string of 2D array of values to append"),
  },
  async ({ spreadsheetId, range, values }) => {
    const parsed = JSON.parse(values);
    const res = await sheets.spreadsheets.values.append({
      spreadsheetId,
      range,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: parsed },
    });
    return {
      content: [{
        type: "text" as const,
        text: JSON.stringify({
          updatedRange: res.data.updates?.updatedRange,
          updatedRows: res.data.updates?.updatedRows,
          updatedCells: res.data.updates?.updatedCells,
        }, null, 2),
      }],
    };
  }
);

// Batch update a spreadsheet
server.tool(
  "sheets_batch_update",
  "Execute batch update requests on a spreadsheet. Supports all Sheets API request types (formatting, merging, charts, etc).",
  {
    spreadsheetId: z.string().describe("The spreadsheet ID"),
    requests: z.string().describe("JSON string of an array of Google Sheets API request objects"),
  },
  async ({ spreadsheetId, requests }) => {
    const parsed = JSON.parse(requests);
    const res = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: parsed },
    });
    return {
      content: [{ type: "text" as const, text: JSON.stringify(res.data, null, 2) }],
    };
  }
);

// Get spreadsheet metadata
server.tool(
  "sheets_get",
  "Get spreadsheet metadata including sheet names and properties",
  {
    spreadsheetId: z.string().describe("The spreadsheet ID"),
  },
  async ({ spreadsheetId }) => {
    const res = await sheets.spreadsheets.get({ spreadsheetId });
    return {
      content: [{
        type: "text" as const,
        text: JSON.stringify({
          title: res.data.properties?.title,
          sheets: res.data.sheets?.map((s) => ({
            sheetId: s.properties?.sheetId,
            title: s.properties?.title,
            rowCount: s.properties?.gridProperties?.rowCount,
            columnCount: s.properties?.gridProperties?.columnCount,
          })),
        }, null, 2),
      }],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
